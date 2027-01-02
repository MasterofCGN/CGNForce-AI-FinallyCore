import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const secret = "tool-broker-test-secret-with-at-least-32-characters";
const port = 19000 + Math.floor(Math.random() * 1000);
const base = "http://127.0.0.1:" + port;
let child;

beforeAll(async () => {
  child = spawn(process.execPath, ["src/server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), CGN_TOOL_BROKER_SECRET: secret },
    stdio: "ignore"
  });
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(base + "/health");
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(100);
  }
  expect(ready, "Tool Broker should start and expose health endpoint").toBe(true);
}, 10_000);

afterAll(() => {
  if (child && !child.killed) child.kill("SIGTERM");
});

async function execute(tool, input, headers = {}) {
  return fetch(base + "/v1/tools/execute", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ tool, input })
  });
}

describe("CGN Tool Broker security boundary", () => {
  it("rejects requests without internal bearer authentication", async () => {
    const response = await execute("sha256.digest", { text: "abc" });
    expect(response.status).toBe(401);
  });

  it("executes allowlisted text analysis and returns bounded metadata", async () => {
    const response = await execute("text.analyze", { text: "hello world\nCGN" }, { authorization: "Bearer " + secret });
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.status).toBe("succeeded");
    expect(result.result.words).toBe(3);
    expect(result.result.lines).toBe(2);
    expect(result.result.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects arbitrary shell and unregistered tools", async () => {
    const response = await execute("shell.exec", { command: "id" }, { authorization: "Bearer " + secret });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("tool_not_allowlisted");
  });

  it("validates JSON without evaluating or executing it", async () => {
    const valid = await execute("json.validate", { text: "{\"safe\":true}" }, { authorization: "Bearer " + secret });
    expect((await valid.json()).result).toEqual({ valid: true, root_type: "object", top_level_keys: 1 });
    const invalid = await execute("json.validate", { text: "{broken" }, { authorization: "Bearer " + secret });
    expect((await invalid.json()).result.valid).toBe(false);
  });

  it("rejects non-HTTP URL schemes and embedded credentials", async () => {
    const fileUrl = await execute("url.parse", { url: "file:///etc/passwd" }, { authorization: "Bearer " + secret });
    expect(fileUrl.status).toBe(400);
    expect((await fileUrl.json()).error).toBe("only_http_https_urls_without_credentials_are_allowed");
    const credentialUrl = await execute("url.parse", { url: "https://user:password@example.test/path" }, { authorization: "Bearer " + secret });
    expect(credentialUrl.status).toBe(400);
  });

  it("enforces request body size and JSON content type", async () => {
    const type = await fetch(base + "/v1/tools/execute", {
      method: "POST",
      headers: { authorization: "Bearer " + secret, "content-type": "text/plain" },
      body: "not json"
    });
    expect(type.status).toBe(415);
    const large = await execute("text.analyze", { text: "x".repeat(70_000) }, { authorization: "Bearer " + secret });
    expect(large.status).toBe(413);
  });
});
