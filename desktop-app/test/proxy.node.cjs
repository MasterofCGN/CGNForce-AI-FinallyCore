"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { getProxyRequestPolicy, readRequestBody } = require("../proxy.cjs");

test("ordinary desktop API requests retain a bounded 2 MiB body and 30 second timeout", () => {
  assert.deepEqual(getProxyRequestPolicy("/api/v1/workforce/status"), {
    maxBodyBytes: 2 * 1024 * 1024,
    timeoutMs: 30000
  });
});

test("authenticated media upload accepts the API's 100 MiB limit and a longer timeout", () => {
  assert.deepEqual(getProxyRequestPolicy("/api/v1/media/upload"), {
    maxBodyBytes: 100 * 1024 * 1024,
    timeoutMs: 180000
  });
});

test("body reader preserves binary payload bytes", async () => {
  const expected = Buffer.from([0, 1, 2, 127, 128, 255]);
  const actual = await readRequestBody(Readable.from([expected.subarray(0, 2), expected.subarray(2)]), 6);
  assert.deepEqual(actual, expected);
});

test("body reader rejects payloads over the configured limit", async () => {
  const payload = Buffer.alloc(1024 * 1024 + 1, 7);
  await assert.rejects(
    readRequestBody(Readable.from([payload]), 1024 * 1024),
    (error) => error.statusCode === 413 && /Request body exceeds the 1 MiB desktop proxy limit/.test(error.message)
  );
});

test("body reader rejects invalid limits before consuming the request", async () => {
  await assert.rejects(readRequestBody(Readable.from(["x"]), 0), {
    name: "TypeError",
    message: "maxBytes must be a positive safe integer"
  });
});
