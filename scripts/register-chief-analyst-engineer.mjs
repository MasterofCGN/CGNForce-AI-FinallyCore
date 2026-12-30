#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = resolve(root, "skills/chief-analyst-engineer/agent.json");
const skillPath = resolve(root, "skills/chief-analyst-engineer/SKILL.md");
const baseUrl = (process.env.ARTIFACT_HUB_URL ?? "http://127.0.0.1:3001").replace(/\/+$/, "");
const email = process.env.ARTIFACT_HUB_EMAIL ?? process.env.ADMIN_EMAIL;
const password = process.env.ARTIFACT_HUB_PASSWORD ?? process.env.ADMIN_PASSWORD;
const timeoutMs = 10000;

function requireEnv(value, name) {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function request(path, options = {}) {
  const response = await fetch(new URL(path, `${baseUrl}/`), {
    ...options,
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "content-type": "application/json", ...(options.headers ?? {}) }
  });
  const bodyText = await response.text();
  let body;
  try { body = bodyText ? JSON.parse(bodyText) : null; }
  catch { body = { message: bodyText.slice(0, 500) }; }
  if (!response.ok) {
    const message = typeof body?.error === "string" ? body.error : `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function readRuntimeProfile(headers, slug) {
  const result = await request("/api/agents/" + encodeURIComponent(slug), { headers });
  if (result?.agent?.slug !== slug) {
    throw new Error("Registered artifact but the runtime profile is missing; deploy the release that seeds this agent catalog");
  }
  return {
    status: result.agent.status,
    is_enabled: result.agent.is_enabled
  };
}

async function main() {
  requireEnv(email, "ARTIFACT_HUB_EMAIL or ADMIN_EMAIL");
  requireEnv(password, "ARTIFACT_HUB_PASSWORD or ADMIN_PASSWORD");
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
  const headers = { authorization: `Bearer ${login.token}` };
  const query = new URLSearchParams({ type: "agent", q: manifest.slug, limit: "250" });
  const listing = await request(`/api/artifacts?${query}`, { headers });
  const existing = (listing.items ?? []).find((item) => item.slug === manifest.slug);
  const artifact = {
    name: manifest.display_name,
    slug: manifest.slug,
    type: "agent",
    description: manifest.description,
    content: { manifest, instructions },
    tags: manifest.tags,
    status: "active",
    is_enabled: true
  };
  if (existing?.id) {
    const saved = await request(`/api/artifacts/${encodeURIComponent(existing.id)}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(artifact)
    });
    process.stdout.write(JSON.stringify({ action: "updated", id: saved.id, slug: saved.slug, status: saved.status, is_enabled: saved.is_enabled, runtime: await readRuntimeProfile(headers, manifest.slug) }) + "\n");
    return;
  }
  try {
    const saved = await request("/api/artifacts", {
      method: "POST",
      headers,
      body: JSON.stringify(artifact)
    });
    process.stdout.write(JSON.stringify({ action: "created", id: saved.id, slug: saved.slug, status: saved.status, is_enabled: saved.is_enabled, runtime: await readRuntimeProfile(headers, manifest.slug) }) + "\n");
  } catch (error) {
    if (error.status !== 409) throw error;
    const refreshed = await request(`/api/artifacts?${query}`, { headers });
    const raced = (refreshed.items ?? []).find((item) => item.slug === manifest.slug);
    if (!raced?.id) throw error;
    const saved = await request(`/api/artifacts/${encodeURIComponent(raced.id)}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(artifact)
    });
    process.stdout.write(JSON.stringify({ action: "updated-after-conflict", id: saved.id, slug: saved.slug, status: saved.status, is_enabled: saved.is_enabled, runtime: await readRuntimeProfile(headers, manifest.slug) }) + "\n");
  }
}

main().catch((error) => {
  const message = error?.name === "TimeoutError" ? "Artifact Hub request timed out after 10 seconds" : error?.message ?? "Unknown installer failure";
  process.stderr.write(`chief-analyst-engineer registration failed: ${message}\n`);
  process.exitCode = 1;
});
