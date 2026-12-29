import { describe, expect, it } from "vitest";
import {
  AGENT_CATALOG,
  getAgentProfile,
  routeAgentTask,
  validateAgentCatalog
} from "../src/agent-workforce.js";

describe("distinguished AI workforce catalog", () => {
  it("contains 16 unique, valid specialist profiles", () => {
    expect(AGENT_CATALOG).toHaveLength(16);
    expect(() => validateAgentCatalog()).not.toThrow();
    expect(new Set(AGENT_CATALOG.map((agent) => agent.slug)).size).toBe(16);
    expect(AGENT_CATALOG.every((agent) => agent.seniority === "distinguished")).toBe(true);
  });

  it("keeps all specialist profiles advisory until a governed runtime exists", () => {
    for (const agent of AGENT_CATALOG) {
      expect(agent.autonomy).toBe("advisory-and-draft");
      expect(agent.permittedActions).not.toContain("deploy");
      expect(agent.prohibitedActions).toContain("direct-secret-access");
    }
  });

  it("routes security work to identity and security specialists", () => {
    const plan = routeAgentTask({
      task: "Review JWT authentication, RBAC and API secret rotation",
      tags: ["security", "iam"],
      maxAgents: 3
    });
    const slugs = plan.candidates.map((candidate) => candidate.agent.slug);
    expect(slugs).toContain("security-iam");
    expect(plan.executionMode).toBe("planning-only");
    expect(plan.requiresHumanTriage).toBe(false);
  });

  it("routes AI model serving and RAG work to the corresponding specialists", () => {
    const plan = routeAgentTask({
      task: "Design LLM model serving, token telemetry and RAG retrieval",
      tags: ["llmops", "rag"],
      maxAgents: 5
    });
    const slugs = plan.candidates.map((candidate) => candidate.agent.slug);
    expect(slugs).toContain("llmops-model-serving");
    expect(slugs).toContain("rag-knowledge-engineering");
  });

  it("asks for human triage when no specialist capability matches", () => {
    const plan = routeAgentTask({
      task: "Choose a venue for a private anniversary dinner",
      maxAgents: 2
    });
    expect(plan.candidates).toHaveLength(0);
    expect(plan.requiresHumanTriage).toBe(true);
  });

  it("rejects invalid routing inputs", () => {
    expect(() => routeAgentTask({ task: "short" })).toThrow();
    expect(() => routeAgentTask({ task: "Build API service", maxAgents: 99 })).toThrow();
  });

  it("supports direct lookup by stable specialist slug", () => {
    expect(getAgentProfile("qa-sdet")?.title).toContain("Distinguished");
    expect(getAgentProfile("not-a-real-agent")).toBeUndefined();
  });
});
