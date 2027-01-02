"use strict";

const DEFAULT_PROXY_POLICY = Object.freeze({
  maxBodyBytes: 2 * 1024 * 1024,
  timeoutMs: 30000
});

const MEDIA_UPLOAD_POLICY = Object.freeze({
  maxBodyBytes: 100 * 1024 * 1024,
  timeoutMs: 180000
});

function getProxyRequestPolicy(pathname) {
  if (/^\/api\/media\/upload\/[0-9a-f-]{36}$/i.test(pathname)) return MEDIA_UPLOAD_POLICY;
  return DEFAULT_PROXY_POLICY;
}

async function readRequestBody(request, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError("maxBytes must be a positive safe integer");
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) {
      const limitMiB = Math.ceil(maxBytes / (1024 * 1024));
      const error = new RangeError(`Request body exceeds the ${limitMiB} MiB desktop proxy limit`);
      error.statusCode = 413;
      throw error;
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, total);
}

module.exports = { getProxyRequestPolicy, readRequestBody };
