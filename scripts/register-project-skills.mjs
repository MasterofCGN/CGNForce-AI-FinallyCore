#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const registryPath = resolve(root, "skills/registry.json");
const baseUrl = (process.env.ARTIFACT_HUB_URL ?? "http://127.0.0.1:3001").replace(/\/+$/, "");
const email = process.env.ARTIFACT_HUB_EMAIL ?? process.env.ADMIN_EMAIL;
const password = process.env.ARTIFACT_HUB_PASSWORD ?? process.env.ADMIN_PASSWORD;
const dryRun = process.argv.includes("--dry-run");

async function request(path, options = {}) {
  const response = await fetch(new URL(path, baseUrl + "/"), { ...options, signal: AbortSignal.timeout(10000), headers: { "content-type": "application/json", ...(options.headers ?? {}) } });
  const raw = await response.text();
  let body;
  try { body = raw ? JSON.parse(raw) : null; } catch { body = { message: raw.slice(0, 400) }; }
  if (!response.ok) { const error = new Error(typeof body?.error === "string" ? body.error : "Artifact Hub HTTP " + response.status); error.status = response.status; throw error; }
  return body;
}

async function main() {
  const registry = JSON.parse(await readFile(registryPath, "utf8"));
  if (!Array.isArray(registry.skills) || registry.skills.length !== 3) throw new Error("Expected exactly three project skills in skills/registry.json");
  const entries = await Promise.all(registry.skills.map(async (entry) => {
    const instructions = await readFile(resolve(root, entry.path), "utf8");
    if (!instructions.startsWith("---\nname: " + entry.slug)) throw new Error("Skill frontmatter does not match registry slug: " + entry.slug);
    return { entry, instructions };
  }));
  if (dryRun) { process.stdout.write(JSON.stringify({ mode: "dry-run", count: entries.length, skills: entries.map(({ entry }) => entry.slug) }, null, 2) + "\n"); return; }
  if (!email || !password) throw new Error("ARTIFACT_HUB_EMAIL and ARTIFACT_HUB_PASSWORD are required");
  const login = await request("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  if (!login?.token) throw new Error("Artifact Hub login did not return a token");
  const headers = { authorization: "Bearer " + login.token };
  for (const { entry } of entries) {
    const runtime = await request("/api/agents/" + encodeURIComponent(entry.slug), { headers });
    if (runtime?.agent?.slug !== entry.slug) {
      throw new Error("Runtime catalog is missing " + entry.slug + "; deploy the release containing all 19 workforce profiles before registering its skill");
    }
  }
  for (const { entry } of entries) {
    const runtime = await request("/api/agents/" + encodeURIComponent(entry.slug), { headers });
    if (runtime?.agent?.slug !== entry.slug) {
      throw new Error("Runtime catalog is missing " + entry.slug + "; deploy the release containing all 19 workforce profiles before registering its skill");
    }
  }
  const outcomes = [];
  for (const { entry, instructions } of entries) {
    const query = new URLSearchParams({ type: "skill", q: entry.slug, limit: "250" });
    const listing = await request("/api/artifacts?" + query, { headers });
    const existing = (listing.items ?? []).find((item) => item.slug === entry.slug);
    const payload = { name: entry.name, slug: entry.slug, type: "skill", description: "Project skill: " + entry.slug, content: { manifest: entry, instructions }, tags: entry.triggers, status: "active", is_enabled: true };
    if (existing?.id) {
      const saved = await request("/api/artifacts/" + encodeURIComponent(existing.id), { method: "PUT", headers, body: JSON.stringify(payload) });
      outcomes.push({ action: "updated", slug: entry.slug, id: saved.id });
    } else {
      try {
        const saved = await request("/api/artifacts", { method: "POST", headers, body: JSON.stringify(payload) });
        outcomes.push({ action: "created", slug: entry.slug, id: saved.id });
      } catch (error) {
        if (error.status !== 409) throw error;
        const refreshed = await request("/api/artifacts?" + query, { headers });
        const raced = (refreshed.items ?? []).find((item) => item.slug === entry.slug);
        if (!raced?.id) throw error;
        const saved = await request("/api/artifacts/" + encodeURIComponent(raced.id), { method: "PUT", headers, body: JSON.stringify(payload) });
        outcomes.push({ action: "updated-after-conflict", slug: entry.slug, id: saved.id });
      }
    }
  }
  process.stdout.write(JSON.stringify({ mode: "registered", count: outcomes.length, outcomes }, null, 2) + "\n");
}
main().catch((error) => { process.stderr.write("Project skill registration failed: " + (error?.name === "TimeoutError" ? "Artifact Hub request timed out after 10 seconds" : error?.message ?? "Unknown registration failure") + "\n"); process.exitCode = 1; });
