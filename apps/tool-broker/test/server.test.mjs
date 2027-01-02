import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const secret = "tool-broker-test-secret-with-at-least-32-characters";
const port = 19000 + Math.floor(Math.random() * 1000);
let child;
const base = "http://127.0.0.1:" + port;

before(async () => {
  child = spawn(process.execPath, ["src/server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), CGN_TOOL_BROKER_SECRET: secret },
    stdio: "ignore"
  });
  child.once("error", (error) => { throw error; });
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(base + "/health");
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(100);
  }
  assert.equal(ready, true, "Tool Broker should start and expose health endpoint");
});

after(() => {
  if (child && !child.killed) child.kill("SIGTERM");
});

test("rejects requests without internal bearer authentication", async () => {
  const response = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tool: "sha256.digest", input: { text: "abc" } })
  });
  assert.equal(response.status, 401);
});

test("executes allowlisted text analysis and returns bounded metadata", async () => {
  const response = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify({ tool: "text.analyze", input: { text: "hello world\nCGN" } })
  });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.status, "succeeded");
  assert.equal(result.result.words, 3);
  assert.equal(result.result.lines, 2);
  assert.match(result.result.sha256, /^[a-f0-9]{64}$/);
});

test("rejects arbitrary shell and unregistered tools", async () => {
  const response = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify({ tool: "shell.exec", input: { command: "id" } })
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "tool_not_allowlisted");
});

test("validates JSON without evaluating or executing it", async () => {
  const valid = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify({ tool: "json.validate", input: { text: "{\"safe\":true}" } })
  });
  assert.deepEqual((await valid.json()).result, { valid: true, root_type: "object", top_level_keys: 1 });
  const invalid = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify({ tool: "json.validate", input: { text: "{broken" } })
  });
  assert.equal((await invalid.json()).result.valid, false);
});

test("URL parser rejects non-HTTP protocols and embedded credentials", async () => {
  const response = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify({ tool: "url.parse", input: { url: "file:///etc/passwd" } })
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "only_http_https_urls_without_credentials_are_allowed");
});

test("enforces request body size and JSON content type", async () => {
  const type = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "text/plain" },
    body: "not json"
  });
  assert.equal(type.status, 415);
  const large = await fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify({ tool: "text.analyze", input: { text: "x".repeat(70_000) } })
  });
  assert.equal(large.status, 413);
});
