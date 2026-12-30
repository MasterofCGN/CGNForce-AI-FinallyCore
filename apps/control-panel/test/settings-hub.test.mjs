import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const javascript = readFileSync(new URL("../public/control-panel.js", import.meta.url), "utf8");
const stylesheet = readFileSync(new URL("../public/control-panel.css", import.meta.url), "utf8");

describe("Control Panel Settings & Connections hub", () => {
  it("registers Settings as the final primary navigation destination", () => {
    const navigation = html.match(/<nav class="main-nav"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(navigation).toContain('data-page="settings"');
    expect(navigation.lastIndexOf('data-page="settings"')).toBeGreaterThan(navigation.lastIndexOf('data-page="workforce"'));
  });

  it("renders all operator configuration and runtime status fields", () => {
    expect(html).toContain('id="page-settings"');
    for (const id of [
      "settings-api-endpoint",
      "settings-auth-state",
      "settings-identity",
      "settings-role",
      "settings-runtime-state",
      "settings-worker-state",
      "settings-provider-state",
      "settings-approval-state",
      "settings-agent-count",
      "settings-runtime-note"
    ]) {
      expect(html).toContain('id="' + id + '"');
    }
  });

  it("loads authenticated runtime status and identity from the API", () => {
    expect(javascript).toContain('api("/api/v1/workforce/me")');
    expect(javascript).toContain('api("/api/v1/workforce/status")');
    expect(javascript).toContain('if (page === "settings") void loadSettings()');
  });

  it("keeps access tokens session-scoped and never exposes provider secrets in the UI", () => {
    expect(javascript).toContain('sessionStorage.setItem(TOKEN_KEY, value)');
    expect(javascript).not.toContain('localStorage.setItem(TOKEN_KEY');
    expect(html).toContain("ห้ามใส่ service-role key หรือ provider secret");
    expect(html).toContain("อย่าวาง SUPABASE_SERVICE_ROLE_KEY, provider key หรือ password");
  });

  it("provides a responsive settings layout", () => {
    expect(stylesheet).toContain(".settings-grid");
    expect(stylesheet).toContain("@media (max-width: 900px)");
  });
});
