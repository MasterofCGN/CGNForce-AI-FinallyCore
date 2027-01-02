import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const javascript = readFileSync(new URL("../public/control-panel.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../public/cgn-ui-v2.css", import.meta.url), "utf8");
const artifactHub = readFileSync(new URL("../../artifact-hub/src/server.ts", import.meta.url), "utf8");
const broker = readFileSync(new URL("../../tool-broker/src/server.mjs", import.meta.url), "utf8");
const compose = readFileSync(new URL("../../../docker-compose.yml", import.meta.url), "utf8");
const lock = JSON.parse(readFileSync(new URL("../../../package-lock.json", import.meta.url), "utf8"));

describe("CGN Tool Broker integration contract", () => {
  it("registers a usable Tool Broker workspace in Control Deck UI v2", () => {
    expect(html).toContain('data-page="tools"');
    expect(html).toContain('id="page-tools"');
    expect(html).toContain('id="tool-broker-form"');
    expect(javascript).toContain('api("/api/tools/execute"');
    expect(javascript).toContain('tools: "Tool Broker"');
    expect(javascript).toContain('module.slug === "tool-broker" ? "tools"');
    expect(javascript).toContain('output.textContent = JSON.stringify(result, null, 2)');
    expect(css).toContain(".tool-broker-output");
  });

  it("exposes only role-gated, schema-validated allowlisted operations through Artifact Hub", () => {
    expect(artifactHub).toContain('app.post("/api/tools/execute", auth, roles("owner", "admin", "editor")');
    expect(artifactHub).toContain("z.discriminatedUnion(\"tool\"");
    expect(artifactHub).toContain("CGN_TOOL_BROKER_SECRET");
    expect(artifactHub).toContain("AbortSignal.timeout(6000)");
    expect(artifactHub).toContain('await log(req.user!.id, "tool_broker.executed"');
    expect(artifactHub).not.toContain('tool: z.string(), input: z.any()');
  });

  it("runs a deterministic allowlist with no shell, filesystem or outbound network access", () => {
    for (const tool of ["text.analyze", "json.validate", "sha256.digest", "url.parse"]) {
      expect(broker).toContain('case "' + tool + '"');
    }
    expect(broker).toContain("timingSafeEqual");
    expect(broker).toContain("MAX_BODY_BYTES = 64 * 1024");
    expect(broker).toContain("MAX_REQUESTS_PER_WINDOW = 30");
    expect(broker).not.toContain("child_process");
    expect(broker).not.toContain("eval(");
    expect(broker).not.toContain("new Function");
    expect(compose).toContain("internal: true");
    expect(compose).toContain("read_only: true");
    expect(compose).toContain("cap_drop:");
    expect(compose).toContain("no-new-privileges:true");
    expect(compose).toContain("mem_limit: 128m");
    expect(compose).toContain("pids_limit: 32");
  });

  it("registers both npm workspace manifest and lockfile symlink", () => {
    expect(lock.packages["apps/tool-broker"]).toEqual({ name: "@cgn/tool-broker", version: "0.1.0" });
    expect(lock.packages["node_modules/@cgn/tool-broker"]).toEqual({ resolved: "apps/tool-broker", link: true });
  });
});
