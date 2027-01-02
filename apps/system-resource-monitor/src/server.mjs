import http from "node:http";
import { URL } from "node:url";
import { collectMetrics } from "./metrics.mjs";

const host = process.env.CGN_MONITOR_HOST || "127.0.0.1";
const port = Number(process.env.CGN_MONITOR_PORT || 3031);
const token = process.env.CGN_MONITOR_ACCESS_TOKEN || "";
const diskPath = process.env.CGN_MONITOR_DISK_PATH || process.cwd();
const allowedOrigins = new Set((process.env.CGN_MONITOR_ALLOWED_ORIGINS || "http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3031,http://localhost:3031").split(",").map((value) => value.trim()).filter(Boolean));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("CGN_MONITOR_PORT must be an integer between 1 and 65535");
if (allowedOrigins.size === 0) throw new Error("CGN_MONITOR_ALLOWED_ORIGINS must contain at least one origin");
const rate = new Map();
const maxRequests = 60;
const windowMs = 60_000;

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(payload), "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" });
  res.end(payload);
}
function authorized(req) {
  const header = req.headers.authorization || "";
  return token.length >= 32 && header.startsWith("Bearer ") && header.slice(7) === token;
}
function rateAllowed(ip) {
  const now = Date.now();
  const current = rate.get(ip);
  if (!current || now - current.startedAt >= windowMs) {
    if (rate.size >= 10_000) {
      for (const [key, value] of rate) if (now - value.startedAt >= windowMs) rate.delete(key);
      if (rate.size >= 10_000) rate.delete(rate.keys().next().value);
    }
    rate.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= maxRequests;
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return json(res, 403, { error: "origin_not_allowed" });
  if (origin) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "Origin");
  }
  res.setHeader("access-control-allow-headers", "authorization");
  res.setHeader("access-control-allow-methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }
  if (!rateAllowed(req.socket.remoteAddress || "unknown")) return json(res, 429, { error: "rate_limited" });
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { status: "ok", service: "system-resource-monitor", authenticatedMetrics: token.length >= 32 });
  if (req.method !== "GET" || url.pathname !== "/api/metrics") return json(res, 404, { error: "not_found" });
  if (!authorized(req)) return json(res, 401, { error: "unauthorized" });
  try {
    return json(res, 200, await collectMetrics({ diskPath }));
  } catch {
    return json(res, 503, { error: "metrics_unavailable" });
  }
});

if (token.length < 32) {
  process.stderr.write("CGN_MONITOR_ACCESS_TOKEN must contain at least 32 characters; refusing to start.\n");
  process.exitCode = 1;
} else {
  server.listen(port, host, () => process.stdout.write(`System Resource Monitor listening on http://${host}:${port}\n`));
  server.on("error", (error) => {
    process.stderr.write(`server_error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
