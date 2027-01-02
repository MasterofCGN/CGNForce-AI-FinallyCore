import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8090);
const SECRET = process.env.CGN_TOOL_BROKER_SECRET ?? "";
const MAX_BODY_BYTES = 64 * 1024;
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 30;
const requestWindows = new Map();

if (SECRET.length < 32 || SECRET.startsWith("CHANGE_ME")) {
  throw new Error("CGN_TOOL_BROKER_SECRET must be a private random value of at least 32 characters");
}
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be a valid TCP port");
}

function json(response, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": String(body.length),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(body);
}

function allowRate(ip, now = Date.now()) {
  const current = (requestWindows.get(ip) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (current.length >= MAX_REQUESTS_PER_WINDOW) {
    requestWindows.set(ip, current);
    return false;
  }
  current.push(now);
  requestWindows.set(ip, current);
  if (requestWindows.size > 2048) {
    for (const [key, stamps] of requestWindows) {
      if (!stamps.length || now - stamps[stamps.length - 1] >= WINDOW_MS) requestWindows.delete(key);
    }
  }
  return true;
}

function validateTree(value, depth = 0) {
  if (depth > 12) throw new Error("payload_depth_exceeded");
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("non_finite_number");
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 500) throw new Error("array_limit_exceeded");
    for (const item of value) validateTree(item, depth + 1);
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length > 100) throw new Error("object_key_limit_exceeded");
    for (const [key, item] of entries) {
      if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error("unsafe_object_key");
      validateTree(item, depth + 1);
    }
    return;
  }
  throw new Error("unsupported_payload_type");
}

function executeTool(tool, input) {
  switch (tool) {
    case "text.analyze": {
      if (typeof input.text !== "string" || input.text.length > 50_000) throw new Error("text_must_be_a_string_up_to_50000_characters");
      const lines = input.text.length ? input.text.split(/\r\n|\r|\n/).length : 0;
      const words = input.text.trim() ? input.text.trim().split(/\s+/u).length : 0;
      return {
        characters: [...input.text].length,
        utf8_bytes: Buffer.byteLength(input.text, "utf8"),
        lines,
        words,
        sha256: createHash("sha256").update(input.text, "utf8").digest("hex")
      };
    }
    case "json.validate": {
      if (typeof input.text !== "string" || input.text.length > 50_000) throw new Error("text_must_be_a_json_string_up_to_50000_characters");
      let value;
      try {
        value = JSON.parse(input.text);
      } catch {
        return { valid: false, error: "invalid_json" };
      }
      validateTree(value);
      return {
        valid: true,
        root_type: value === null ? "null" : Array.isArray(value) ? "array" : typeof value,
        top_level_keys: value && typeof value === "object" && !Array.isArray(value) ? Object.keys(value).length : null
      };
    }
    case "sha256.digest": {
      if (typeof input.text !== "string" || input.text.length > 50_000) throw new Error("text_must_be_a_string_up_to_50000_characters");
      return { algorithm: "sha256", digest: createHash("sha256").update(input.text, "utf8").digest("hex") };
    }
    case "url.parse": {
      if (typeof input.url !== "string" || input.url.length > 2048) throw new Error("url_must_be_a_string_up_to_2048_characters");
      let parsed;
      try {
        parsed = new URL(input.url);
      } catch {
        throw new Error("invalid_url");
      }
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new Error("only_http_https_urls_without_credentials_are_allowed");
      }
      return {
        protocol: parsed.protocol.slice(0, -1),
        hostname: parsed.hostname.toLowerCase(),
        port: parsed.port || null,
        pathname: parsed.pathname,
        query_parameter_count: [...parsed.searchParams.keys()].length,
        has_fragment: parsed.hash.length > 0
      };
    }
    default:
      throw new Error("tool_not_allowlisted");
  }
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("request_body_too_large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (request, response) => {
  const requestId = randomUUID();
  if (request.method === "GET" && request.url === "/health") {
    return json(response, 200, { status: "ok", service: "cgn-tool-broker", policy: "allowlist-v1" });
  }
  if (request.method !== "POST" || request.url !== "/v1/tools/execute") {
    return json(response, 404, { error: "not_found", request_id: requestId });
  }
  const suppliedToken = Buffer.from(String(request.headers.authorization ?? "").replace(/^Bearer /, ""));
  const expectedToken = Buffer.from(SECRET);
  if (!String(request.headers.authorization ?? "").startsWith("Bearer ") || suppliedToken.length !== expectedToken.length || !timingSafeEqual(suppliedToken, expectedToken)) {
    return json(response, 401, { error: "unauthorized", request_id: requestId });
  }
  const callerId = String(request.headers["x-cgn-caller-id"] ?? request.socket.remoteAddress ?? "unknown").slice(0, 80);
  if (!allowRate(callerId)) {
    return json(response, 429, { error: "rate_limit_exceeded", request_id: requestId });
  }
  if (!String(request.headers["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
    return json(response, 415, { error: "application_json_required", request_id: requestId });
  }
  const declaredLength = Number(request.headers["content-length"] ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return json(response, 413, { error: "request_body_too_large", request_id: requestId });
  }
  try {
    const body = await readBody(request);
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        typeof body.tool !== "string" || !body.input || typeof body.input !== "object" || Array.isArray(body.input)) {
      return json(response, 400, { error: "invalid_tool_request", request_id: requestId });
    }
    validateTree(body.input);
    const result = executeTool(body.tool, body.input);
    return json(response, 200, {
      request_id: requestId,
      tool: body.tool,
      status: "succeeded",
      result
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "tool_execution_failed";
    const status = message === "request_body_too_large" ? 413 : 400;
    return json(response, status, { error: message, request_id: requestId });
  }
});

server.requestTimeout = 5_000;
server.headersTimeout = 6_000;
server.keepAliveTimeout = 1_000;
server.listen(PORT, "0.0.0.0", () => {
  process.stdout.write(JSON.stringify({ event: "tool_broker_started", port: PORT, allowlist: ["text.analyze", "json.validate", "sha256.digest", "url.parse"] }) + "\n");
});

function shutdown() {
  server.close((error) => {
    if (error) {
      process.stderr.write("Tool Broker shutdown failed\n");
      process.exitCode = 1;
    }
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
