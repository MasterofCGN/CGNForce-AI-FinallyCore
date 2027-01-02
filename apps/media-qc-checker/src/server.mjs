import http from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { URL } from "node:url";
import { evaluateMedia } from "./qc.mjs";
const execFileAsync = promisify(execFile);
const host = process.env.MEDIA_QC_HOST || "127.0.0.1";
const port = Number(process.env.MEDIA_QC_PORT || 3032);
const token = process.env.MEDIA_QC_ACCESS_TOKEN || "";
const mediaRoot = path.resolve(process.env.MEDIA_QC_ROOT || "./data/media");
const ffprobePath = process.env.MEDIA_QC_FFPROBE_PATH || "ffprobe";
const allowedOrigins = new Set((process.env.MEDIA_QC_ALLOWED_ORIGINS || "http://127.0.0.1:3000,http://localhost:3000").split(",").map((item) => item.trim()).filter(Boolean));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("MEDIA_QC_PORT must be an integer between 1 and 65535");
if (allowedOrigins.size === 0) throw new Error("MEDIA_QC_ALLOWED_ORIGINS must contain at least one origin");
const requestCounts = new Map();
function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(payload), "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(payload);
}
function isAuthorized(req) {
  const header = req.headers.authorization || "";
  return token.length >= 32 && header.startsWith("Bearer ") && header.slice(7) === token;
}
function allowRequest(ip) {
  const now = Date.now();
  const entry = requestCounts.get(ip);
  if (!entry || now - entry.startedAt >= 60_000) {
    if (requestCounts.size >= 10_000) {
      for (const [key, value] of requestCounts) if (now - value.startedAt >= 60_000) requestCounts.delete(key);
      if (requestCounts.size >= 10_000) requestCounts.delete(requestCounts.keys().next().value);
    }
    requestCounts.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 30;
}
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) throw Object.assign(new Error("Request body too large"), { statusCode: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Invalid JSON body"), { statusCode: 400 }); }
}
async function resolveMediaFile(inputPath) {
  if (typeof inputPath !== "string" || !inputPath.trim() || inputPath.length > 2048) throw Object.assign(new Error("filePath is required"), { statusCode: 400 });
  const root = await realpath(mediaRoot);
  const candidate = await realpath(path.isAbsolute(inputPath) ? inputPath : path.resolve(root, inputPath));
  const relative = path.relative(root, candidate);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw Object.assign(new Error("File is outside MEDIA_QC_ROOT"), { statusCode: 403 });
  const metadata = await stat(candidate);
  if (!metadata.isFile()) throw Object.assign(new Error("Target is not a regular file"), { statusCode: 400 });
  return { filePath: candidate, sizeBytes: metadata.size };
}
async function probe(filePath) {
  const { stdout } = await execFileAsync(ffprobePath, ["-v", "error", "-show_format", "-show_streams", "-of", "json", filePath], { timeout: 20_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
  return JSON.parse(stdout);
}
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return json(res, 403, { error: "origin_not_allowed" });
  if (origin) { res.setHeader("access-control-allow-origin", origin); res.setHeader("vary", "Origin"); }
  res.setHeader("access-control-allow-headers", "authorization, content-type");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  if (!allowRequest(req.socket.remoteAddress || "unknown")) return json(res, 429, { error: "rate_limited" });
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { status: "ok", service: "media-qc-checker", ffprobeConfigured: Boolean(ffprobePath) });
  if (req.method !== "POST" || url.pathname !== "/api/qc") return json(res, 404, { error: "not_found" });
  if (!isAuthorized(req)) return json(res, 401, { error: "unauthorized" });
  try {
    const body = await readBody(req);
    const file = await resolveMediaFile(body.filePath);
    const metadata = await probe(file.filePath);
    return json(res, 200, { file: { name: path.basename(file.filePath), sizeBytes: file.sizeBytes }, ...evaluateMedia(metadata, body.policy || {}) });
  } catch (error) {
    const status = error.statusCode || (error.code === "ENOENT" ? 404 : error.killed ? 504 : 503);
    const message = error.statusCode ? error.message : error.code === "ENOENT" ? "File or ffprobe executable not found" : error.killed ? "ffprobe timed out" : "Media probe failed";
    return json(res, status, { error: "media_qc_failed", message });
  }
});
if (token.length < 32) {
  process.stderr.write("MEDIA_QC_ACCESS_TOKEN must contain at least 32 characters; refusing to start.\n");
  process.exitCode = 1;
} else {
  server.listen(port, host, () => process.stdout.write(`Media QC Checker listening on http://${host}:${port}\n`));
  server.on("error", (error) => { process.stderr.write(`server_error: ${error.message}\n`); process.exitCode = 1; });
}
