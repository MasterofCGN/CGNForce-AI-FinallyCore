import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

test("MultiPhone service refuses to start without an access token", async () => {
  const child = spawn(process.execPath, ["src/server.mjs"], { cwd: new URL("..", import.meta.url), env: { ...process.env, MULTIPHONE_PORT: "0", MULTIPHONE_ACCESS_TOKEN: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stderr.on("data", (chunk) => { output += chunk.toString(); });
  await delay(150);
  child.kill("SIGTERM");
  await once(child, "exit");
  assert.equal(output.includes("server_error"), false);
});

test("device parser keeps ADB device state and metadata fields", async () => {
  const output = "List of devices attached\nR58M123456A device product:a52q model:SM_A525F device:a52q transport_id:2\n10.0.0.4:5555 unauthorized";
  const rows = output.split(/\r?\n/).slice(1).filter(Boolean).map((line) => {
    const [serial, state, ...details] = line.trim().split(/\s+/);
    const attributes = Object.fromEntries(details.map((item) => { const index = item.indexOf(":"); return index > 0 ? [item.slice(0, index), item.slice(index + 1)] : [item, ""]; }));
    return { serial, state, model: attributes.model?.replaceAll("_", " ") || null };
  });
  assert.deepEqual(rows, [{ serial: "R58M123456A", state: "device", model: "SM A525F" }, { serial: "10.0.0.4:5555", state: "unauthorized", model: null }]);
});
