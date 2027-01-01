#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = resolve(root, "skills/github-shipping-expert-ai/agent.json");
const skillPath = resolve(root, "skills/github-shipping-expert-ai/SKILL.md");
const baseUrl = (process.env.ARTIFACT_HUB_URL ?? "http://127.0.0.1:3001").replace(/\/+$/, "");
const email = process.env.ARTIFACT_HUB_EMAIL ?? process.env.ADMIN_EMAIL;
const password = process.env.ARTIFACT_HUB_PASSWORD ?? process.env.ADMIN_PASSWORD;

async function request(path, options = {}) {
  const response = await fetch(new URL(path, baseUrl + "/"), {
    ...options,
    signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", ...(options.headers ?? {}) }
  });
  const raw = await response.text();
  let body;
  try { body = raw ? JSON.parse(raw) : null; }
  catch { body = { message: raw.slice(0, 300) }; }
  if (!response.ok) {
    const error = new Error(typeof body?.error === "string" ? body.error : "HTTP " + response.status);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function main() {
  if (!email || !password) throw new Error("Set ARTIFACT_HUB_EMAIL and ARTIFACT_HUB_PASSWORD");
  const [manifestText, instructions] = await Promise.all([
    readFile(manifestPath, "utf8"),
    readFile(skillPath, "utf8")
  ]);
  const manifest = JSON.parse(manifestText);
  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  if (!login?.token) throw new Error("Artifact Hub login did not return a token");
  const headers = { authorization: "Bearer " + login.token };
  const query = new URLSearchParams({ type: "skill", q: manifest.slug, limit: "250" });
  const listing = await request("/api/artifacts?" + query, { headers });
  const existing = (listing.items ?? []).find(item => item.slug === manifest.slug);
  const payload = {
    name: manifest.display_name,
    slug: manifest.slug,
    type: "skill",
    description: manifest.description,
    content: { manifest, instructions },
    tags: manifest.tags,
    status: "active",
    is_enabled: true
  };
  let saved;
  if (existing?.id) {
    saved = await request("/api/artifacts/" + encodeURIComponent(existing.id), {
      method: "PUT", headers, body: JSON.stringify(payload)
    });
  } else {
    try {
      saved = await request("/api/artifacts", {
        method: "POST", headers, body: JSON.stringify(payload)
      });
    } catch (error) {
      if (error.status !== 409) throw error;
      const refreshed = await request("/api/artifacts?" + query, { headers });
      const raced = (refreshed.items ?? []).find(item => item.slug === manifest.slug);
      if (!raced?.id) throw error;
      saved = await request("/api/artifacts/" + encodeURIComponent(raced.id), {
        method: "PUT", headers, body: JSON.stringify(payload)
      });
    }
  }
  const verify = await request("/api/artifacts?" + query, { headers });
  const active = (verify.items ?? []).find(item => item.slug === manifest.slug);
  if (!active || active.status !== "active" || active.is_enabled !== true) {
    throw new Error("Artifact Hub did not confirm active and enabled state");
  }
  process.stdout.write(JSON.stringify({
    action: existing ? "updated" : "created",
    id: saved.id ?? active.id,
    slug: active.slug,
    status: active.status,
    is_enabled: active.is_enabled
  }) + "\n");
}

main().catch(error => {
  const message = error?.name === "TimeoutError" ? "Artifact Hub request timed out after 10 seconds" : error?.message ?? "Unknown installer failure";
  process.stderr.write("github-shipping-expert-ai registration failed: " + message + "\n");
  process.exitCode = 1;
});
