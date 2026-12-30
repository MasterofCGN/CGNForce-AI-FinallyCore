import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const javascript = readFileSync(new URL("../public/baemoo.js", import.meta.url), "utf8");
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

describe("BaeMoo authenticated chat workspace", () => {
  it("provides a real chat composer and conversation history surface", () => {
    expect(html).toContain('id="chatMessages"');
    expect(html).toContain('id="chatInput"');
    expect(html).toContain('id="sendMessage"');
    expect(html).toContain('id="conversationList"');
    expect(html).toContain('id="newConversation"');
  });

  it("uses the CGN authenticated API and persists conversations", () => {
    expect(javascript).toContain("/api/v1/baemoo/conversations");
    expect(javascript).toContain("/api/v1/workforce/me");
    expect(javascript).toContain("/api/v1/workforce/status");
    expect(javascript).toContain("sessionStorage.getItem(TOKEN_KEY)");
    expect(javascript).not.toContain("localStorage.setItem(TOKEN_KEY");
  });

  it("gates chat on live runtime readiness", () => {
    expect(javascript).toContain("state.runtimeReady = Boolean(runtime.inference_ready)");
    expect(javascript).toContain("if (!state.runtimeReady)");
    expect(html).toContain("Provider API key, service-role key, JWT secret และ password");
  });

  it("documents the implemented API and the remaining model-management boundaries", () => {
    expect(readme).toContain("PostgreSQL-persisted conversations and messages");
    expect(readme).toContain("Local model weight download, training/fine-tuning");
  });
});
