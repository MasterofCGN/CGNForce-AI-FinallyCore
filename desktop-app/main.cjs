"use strict";

const { app, BrowserWindow, shell } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff",
  ".woff2": "font/woff2", ".ttf": "font/ttf"
};

let localServer;
let localOrigin = "";

function resolveApiBase() {
  const port = process.env.CGN_AI_CENTER_PORT || "3000";
  const parsed = new URL(process.env.CGN_DESKTOP_API_URL || "http://127.0.0.1:" + port);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error("CGN_DESKTOP_API_URL must be an HTTP/HTTPS URL without embedded credentials");
  }
  return parsed;
}

function resourcePaths() {
  if (app.isPackaged) {
    return { web: path.join(process.resourcesPath, "web"), docs: path.join(process.resourcesPath, "docs") };
  }
  return { web: path.resolve(__dirname, "../apps/control-panel/public"), docs: path.resolve(__dirname, "../docs") };
}

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  response.end(JSON.stringify(value));
}

async function readRequestBody(request, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("Request body exceeds the 2 MiB desktop proxy limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function proxyApi(request, response, apiBase) {
  if (request.method === "OPTIONS") {
    response.writeHead(405, { allow: "GET, HEAD, POST, PUT, PATCH, DELETE" });
    response.end();
    return;
  }
  const target = new URL(request.url, apiBase);
  if (target.origin !== apiBase.origin) return sendJson(response, 400, { error: "Invalid API proxy target" });
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (["host", "origin", "connection", "content-length", "transfer-encoding"].includes(name)) continue;
    if (Array.isArray(value)) headers.set(name, value.join(", "));
    else if (value !== undefined) headers.set(name, String(value));
  }
  const body = ["GET", "HEAD"].includes(request.method) ? undefined : await readRequestBody(request, 2 * 1024 * 1024);
  const upstream = await fetch(target, { method: request.method, headers, body, signal: AbortSignal.timeout(30000) });
  const outputHeaders = {};
  for (const [name, value] of upstream.headers) {
    if (["connection", "content-length", "content-encoding", "transfer-encoding"].includes(name)) continue;
    outputHeaders[name] = value;
  }
  outputHeaders["x-content-type-options"] = "nosniff";
  response.writeHead(upstream.status, outputHeaders);
  if (request.method === "HEAD" || upstream.status === 204 || upstream.status === 304) return response.end();
  response.end(Buffer.from(await upstream.arrayBuffer()));
}

function locateStaticFile(pathname, roots) {
  let root = roots.web;
  let relative = pathname;
  if (pathname === "/baemoo-ai" || pathname.startsWith("/baemoo-ai/")) {
    root = path.join(roots.web, "baemoo-ai");
    relative = pathname.slice("/baemoo-ai".length);
  } else if (pathname === "/docs" || pathname.startsWith("/docs/")) {
    root = roots.docs;
    relative = pathname.slice("/docs".length);
  }
  let decoded;
  try { decoded = decodeURIComponent(relative); } catch { return null; }
  if (!decoded || decoded === "/") decoded = "/index.html";
  const file = path.resolve(root, "." + decoded);
  const rel = path.relative(root, file);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  try {
    const resolved = fs.statSync(file).isDirectory() ? path.join(file, "index.html") : file;
    return fs.statSync(resolved).isFile() ? resolved : null;
  } catch { return null; }
}

function createLocalServer() {
  const roots = resourcePaths();
  const apiBase = resolveApiBase();
  return http.createServer(async (request, response) => {
    try {
      const parsed = new URL(request.url || "/", "http://127.0.0.1");
      if (parsed.pathname === "/health" || parsed.pathname.startsWith("/api/")) {
        await proxyApi(request, response, apiBase);
        return;
      }
      if (!["GET", "HEAD"].includes(request.method)) return sendJson(response, 405, { error: "Method not allowed" });
      const file = locateStaticFile(parsed.pathname, roots);
      if (!file) return sendJson(response, 404, { error: "Not found" });
      const stat = fs.statSync(file);
      response.writeHead(200, {
        "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
        "content-length": stat.size,
        "cache-control": path.basename(file) === "index.html" ? "no-cache" : "public, max-age=300",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "content-security-policy": "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
      });
      if (request.method === "HEAD") return response.end();
      fs.createReadStream(file).pipe(response);
    } catch (error) {
      if (!response.headersSent) sendJson(response, 502, { error: "Desktop local gateway failed", detail: error.message });
      else response.destroy(error);
    }
  });
}

async function createWindow() {
  if (!localServer || !localServer.listening) {
    localServer = createLocalServer();
    await new Promise((resolve, reject) => {
      localServer.once("error", reject);
      localServer.listen(0, "127.0.0.1", resolve);
    });
    const address = localServer.address();
    localOrigin = "http://127.0.0.1:" + address.port;
  }
  const window = new BrowserWindow({
    width: 1440, height: 960, minWidth: 900, minHeight: 620,
    show: false, autoHideMenuBar: true, backgroundColor: "#050611",
    title: "CGNForce AI FinallyCore",
    icon: path.join(__dirname, "assets", "cgnforce-icon-256.png"),
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true }
  });
  window.setContentProtection(true);
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(localOrigin + "/")) return { action: "allow" };
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(localOrigin + "/")) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  await window.loadURL(localOrigin + "/");
}

app.whenReady().then(async () => {
  await createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow(); });
}).catch((error) => {
  console.error("CGNForce desktop startup failed:", error);
  app.quit();
});
app.on("before-quit", () => { if (localServer) localServer.close(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
