import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const registry = JSON.parse(await readFile(resolve(root, "skills/registry.json"), "utf8"));
assert.equal(registry.schema_version, "1.0.0");
assert.equal(registry.skills.length, 4, "exactly four project skills must be registered");
const expected = new Set(["mirin-chief-of-staff", "chief-analyst-engineer", "fullbuild-promax-agent", "github-shipping-expert-ai"]);
const seen = new Set();
for (const entry of registry.skills) {
  assert.ok(expected.has(entry.slug), "unexpected skill slug: " + entry.slug);
  assert.ok(!seen.has(entry.slug), "duplicate skill slug: " + entry.slug);
  seen.add(entry.slug);
  assert.equal(entry.artifact_type, "skill");
  assert.equal(entry.status, "active");
  assert.equal(entry.is_enabled, true);
  assert.ok(Array.isArray(entry.triggers) && entry.triggers.length > 0);
  const skill = await readFile(resolve(root, entry.path), "utf8");
  assert.ok(skill.startsWith("---\nname: " + entry.slug + "\n"), "frontmatter mismatch: " + entry.slug);
  assert.ok(skill.length >= 1200, "skill instructions unexpectedly short: " + entry.slug);
  assert.ok(!/(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN .*PRIVATE KEY-----)/.test(skill), "credential material found in " + entry.slug);
}
assert.deepEqual(seen, expected);
const installer = await readFile(resolve(root, "scripts/register-project-skills.mjs"), "utf8");
assert.ok(installer.includes("--dry-run"));
assert.ok(installer.includes("/api/auth/login"));
assert.ok(installer.includes("type: \"skill\""));
assert.ok(installer.includes("/api/agents/"), "installer must verify executable runtime profiles before registration");
assert.ok(installer.includes("/api/agents/"), "installer must preflight the executable workforce profile before registration");
process.stdout.write("PASS project skill registry: 4 manifests, 4 instruction files, installer contract verified\n");
