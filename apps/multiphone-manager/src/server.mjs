import http from "node:http";
import os from "node:os";
import { statfs } from "node:fs/promises";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { URL } from "node:url";
import { parseDevices } from "./adb.mjs";

const execFileAsync = promisify(execFile);
const host = process.env.MULTIPHONE_HOST || "127.0.0.1";
const port = Number(process.env.MULTIPHONE_PORT || 3030);
const adbPath = process.env.ADB_PATH || "adb";
const scrcpyPath = process.env.SCRCPY_PATH || "scrcpy";
const configuredMirrorLimit = Number(process.env.MULTIPHONE_MAX_MIRRORS || 2);
const maxMirrors = Number.isInteger(configuredMirrorLimit) ? Math.min(4, Math.max(1, configuredMirrorLimit)) : 2;
const mirrors = new Map();
const token = process.env.MULTIPHONE_ACCESS_TOKEN || "";
const allowedOrigins = new Set((process.env.MULTIPHONE_ALLOWED_ORIGINS || "http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3030,http://localhost:3030").split(",").map((value) => value.trim()).filter(Boolean));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("MULTIPHONE_PORT must be an integer between 1 and 65535");
if (token.length < 32) throw new Error("MULTIPHONE_ACCESS_TOKEN must contain at least 32 characters");
if (allowedOrigins.size === 0) throw new Error("MULTIPHONE_ALLOWED_ORIGINS must contain at least one origin");
const rate = new Map();
const maxRequests = 120;
const windowMs = 60_000;

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(payload), "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(payload);
}
function authorized(req) {
  if (!token) return false;
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") && value.slice(7) === token;
}
function rateAllowed(ip) {
  const now = Date.now();
  const entry = rate.get(ip);
  if (!entry || now - entry.start >= windowMs) {
    if (rate.size >= 10_000) {
      for (const [key, value] of rate) if (now - value.start >= windowMs) rate.delete(key);
      if (rate.size >= 10_000) rate.delete(rate.keys().next().value);
    }
    rate.set(ip, { start: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxRequests;
}
async function adb(args, timeout = 10_000) {
  const { stdout } = await execFileAsync(adbPath, args, { timeout, maxBuffer: 1024 * 1024, windowsHide: true });
  return stdout.trim();
}
async function inspectDevice(serial) {
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(serial)) throw new Error("Invalid device serial");
  const [model, manufacturer, android, sdk, batteryRaw] = await Promise.all([
    adb(["-s", serial, "shell", "getprop", "ro.product.model"]),
    adb(["-s", serial, "shell", "getprop", "ro.product.manufacturer"]),
    adb(["-s", serial, "shell", "getprop", "ro.build.version.release"]),
    adb(["-s", serial, "shell", "getprop", "ro.build.version.sdk"]),
    adb(["-s", serial, "shell", "dumpsys", "battery"])
  ]);
  const level = batteryRaw.match(/level:\s*(\d+)/i);
  const status = batteryRaw.match(/status:\s*(\d+)/i);
  return { serial, model, manufacturer, androidVersion: android, sdk: Number(sdk) || null, batteryPercent: level ? Number(level[1]) : null, batteryStatusCode: status ? Number(status[1]) : null };
}
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return json(res, 403, { error: "origin_not_allowed" });
  if (origin) { res.setHeader("access-control-allow-origin", origin); res.setHeader("vary", "Origin"); }
  res.setHeader("access-control-allow-headers", "authorization, content-type");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  if (!rateAllowed(req.socket.remoteAddress || "unknown")) return json(res, 429, { error: "rate_limited" });
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (req.method === "GET" && url.pathname === "/health") {
    let scrcpyConfigured = false;
    try {
      await execFileAsync(scrcpyPath, ["--version"], { timeout: 2_000, maxBuffer: 64 * 1024, windowsHide: true });
      scrcpyConfigured = true;
    } catch { scrcpyConfigured = false; }
    return json(res, 200, { status: "ok", service: "multiphone-manager", adbConfigured: Boolean(adbPath), scrcpyConfigured, activeMirrors: mirrors.size, authenticated: Boolean(token) });
  }
  if (!authorized(req)) return json(res, 401, { error: "unauthorized" });
  try {
    if (req.method === "GET" && url.pathname === "/api/system") {
      const totalMemoryBytes = os.totalmem();
      const freeMemoryBytes = os.freemem();
      let disk = null;
      try {
        const filesystem = await statfs(process.cwd());
        const blockSize = Number(filesystem.bsize);
        const totalBytes = Number(filesystem.blocks) * blockSize;
        const freeBytes = Number(filesystem.bavail) * blockSize;
        if (Number.isFinite(totalBytes) && totalBytes > 0 && Number.isFinite(freeBytes)) {
          disk = { totalBytes, freeBytes, usedBytes: Math.max(0, totalBytes - freeBytes), usedPercent: Math.round((totalBytes - freeBytes) / totalBytes * 1000) / 10, mountPath: process.cwd() };
        }
      } catch { disk = null; }
      const cpus = os.cpus();
      const loadAverage = os.loadavg();
      return json(res, 200, {
        observedAt: new Date().toISOString(),
        host: { hostname: os.hostname(), platform: os.platform(), architecture: os.arch(), release: os.release(), uptimeSeconds: os.uptime(), processUptimeSeconds: process.uptime(), cpuCount: cpus.length, cpuModel: cpus[0]?.model || "Unknown", loadAverage: os.platform() === "win32" ? null : loadAverage.every(Number.isFinite) ? loadAverage : null },
        memory: { totalBytes: totalMemoryBytes, freeBytes: freeMemoryBytes, usedBytes: totalMemoryBytes - freeMemoryBytes, usedPercent: Math.round((totalMemoryBytes - freeMemoryBytes) / totalMemoryBytes * 1000) / 10 },
        disk,
        services: { adb: adbPath, scrcpy: scrcpyPath, activeMirrors: mirrors.size, maxMirrors }
      });
    }
    if (req.method === "GET" && url.pathname === "/api/devices") {
      const output = await adb(["devices", "-l"]);
      return json(res, 200, { devices: parseDevices(output), observedAt: new Date().toISOString() });
    }
    const mirrorMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/mirror$/);
    if (mirrorMatch) {
      const serial = decodeURIComponent(mirrorMatch[1]);
      if (!/^[A-Za-z0-9._:-]{1,128}$/.test(serial)) return json(res, 400, { error: "invalid_device_serial" });
      if (req.method === "GET") {
        const current = mirrors.get(serial);
        return json(res, 200, { serial, running: Boolean(current), pid: current?.child.pid ?? null, readOnly: true });
      }
      if (req.method !== "POST") return json(res, 405, { error: "method_not_allowed" });
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1024) return json(res, 413, { error: "request_too_large" });
      }
      let action;
      try { action = body ? JSON.parse(body).action : "start"; } catch { return json(res, 400, { error: "invalid_json" }); }
      if (action === "stop") {
        const current = mirrors.get(serial);
        if (!current) return json(res, 200, { serial, running: false, stopped: false });
        current.child.kill("SIGTERM");
        mirrors.delete(serial);
        return json(res, 200, { serial, running: false, stopped: true });
      }
      if (action !== "start") return json(res, 400, { error: "action_must_be_start_or_stop" });
      if (mirrors.has(serial)) return json(res, 409, { error: "mirror_already_running", serial });
      if (mirrors.size >= maxMirrors) return json(res, 429, { error: "mirror_limit_reached", maxMirrors });
      const devices = parseDevices(await adb(["devices", "-l"]));
      const device = devices.find((item) => item.serial === serial && item.state === "device");
      if (!device) return json(res, 409, { error: "device_not_authorized_or_offline" });
      try {
        await execFileAsync(scrcpyPath, ["--version"], { timeout: 5_000, maxBuffer: 64 * 1024, windowsHide: true });
      } catch {
        return json(res, 503, { error: "scrcpy_unavailable", message: "Install scrcpy and configure SCRCPY_PATH before starting screen mirroring" });
      }
      const child = spawn(scrcpyPath, ["--serial", serial, "--no-audio", "--no-control", "--window-title", "CGN MultiPhone · " + serial], { stdio: "ignore", windowsHide: false });
      const entry = { child, startedAt: new Date().toISOString() };
      mirrors.set(serial, entry);
      child.once("error", () => { if (mirrors.get(serial) === entry) mirrors.delete(serial); });
      child.once("exit", () => { if (mirrors.get(serial) === entry) mirrors.delete(serial); });
      return json(res, 202, { serial, running: true, pid: child.pid ?? null, readOnly: true, startedAt: entry.startedAt });
    }
    const match = url.pathname.match(/^\/api\/devices\/([^/]+)$/);
    if (req.method === "GET" && match) return json(res, 200, await inspectDevice(decodeURIComponent(match[1])));
    return json(res, 404, { error: "not_found" });
  } catch (error) {
    const message = error?.code === "ENOENT" ? "Android Debug Bridge (adb) was not found" : error?.killed ? "ADB command timed out" : "ADB command failed";
    return json(res, 503, { error: "device_service_unavailable", message });
  }
});
server.listen(port, host, () => process.stdout.write(`MultiPhone Manager listening on http://${host}:${port}\n`));
server.on("close", () => { for (const { child } of mirrors.values()) child.kill("SIGTERM"); mirrors.clear(); });
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => server.close(() => process.exit(0)));
server.on("error", (error) => { process.stderr.write(`server_error: ${error.message}\n`); process.exitCode = 1; });
