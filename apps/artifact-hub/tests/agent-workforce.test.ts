import { describe, expect, it } from "vitest";
import {
  AGENT_CATALOG,
  buildSequentialAgentPlan,
  getAgentProfile,
  routeAgentTask,
  validateAgentCatalog
} from "../src/agent-workforce.js";

describe("distinguished AI workforce catalog", () => {
  it("contains 19 unique, valid specialist profiles including the three project roles", () => {
    expect(AGENT_CATALOG).toHaveLength(19);
    expect(() => validateAgentCatalog()).not.toThrow();
    expect(new Set(AGENT_CATALOG.map((agent) => agent.slug)).size).toBe(19);
    expect(AGENT_CATALOG.every((agent) => agent.seniority === "distinguished")).toBe(true);
  });

  it("keeps all specialist profiles advisory until a governed runtime exists", () => {
    for (const agent of AGENT_CATALOG) {
      expect(agent.autonomy).toBe("advisory-and-draft");
      expect(agent.permittedActions).not.toContain("deploy");
      expect(agent.prohibitedActions).toContain("direct-secret-access");
    }
  });


  it("routes the three project roles and supports their sequential runtime handoff", () => {
    const mirin = routeAgentTask({
      task: "Mirin /mirin: prioritize tasks and coordinate peer specialists",
      tags: ["chief-of-staff", "orchestration"],
      maxAgents: AGENT_CATALOG.length
    });
    expect(mirin.candidates.map((candidate) => candidate.agent.slug)).toContain("mirin-chief-of-staff");

    const analyst = routeAgentTask({
      task: "Chief Analyst deep research, data analysis and technical audit",
      tags: ["research", "analysis"],
      maxAgents: AGENT_CATALOG.length
    });
    expect(analyst.candidates.map((candidate) => candidate.agent.slug)).toContain("chief-analyst-engineer");

    const fullbuild = routeAgentTask({
      task: "Fullbuild Promax production-grade end-to-end build with APK and release verification",
      tags: ["full-stack", "production", "release"],
      maxAgents: AGENT_CATALOG.length
    });
    expect(fullbuild.candidates.map((candidate) => candidate.agent.slug)).toContain("fullbuild-promax-agent");

    const handoff = buildSequentialAgentPlan([
      "mirin-chief-of-staff",
      "chief-analyst-engineer",
      "fullbuild-promax-agent"
    ]);
    expect(handoff.map((step) => step.dependsOnStepIndex)).toEqual([null, 0, 1]);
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
    expect(getAgentProfile("mirin-chief-of-staff")?.name).toContain("Mirin");
    expect(getAgentProfile("chief-analyst-engineer")?.name).toContain("Chief Analyst");
    expect(getAgentProfile("fullbuild-promax-agent")?.name).toContain("Fullbuild");
    expect(getAgentProfile("not-a-real-agent")).toBeUndefined();
  });

  it("builds a deterministic sequential handoff chain", () => {
    const plan = buildSequentialAgentPlan([
      "product-systems-architecture",
      "backend-data-engineering",
      "qa-sdet"
    ]);
    expect(plan.map((step) => step.stepIndex)).toEqual([0, 1, 2]);
    expect(plan.map((step) => step.dependsOnStepIndex)).toEqual([null, 0, 1]);
    expect(plan.map((step) => step.agent.slug)).toEqual([
      "product-systems-architecture",
      "backend-data-engineering",
      "qa-sdet"
    ]);
  });

  it("rejects duplicate, unknown and oversized sequential plans", () => {
    expect(() => buildSequentialAgentPlan(["qa-sdet", "qa-sdet"])).toThrow("cannot appear twice");
    expect(() => buildSequentialAgentPlan(["not-a-specialist"])).toThrow("Unknown specialist");
    expect(() => buildSequentialAgentPlan([
      "qa-sdet",
      "security-iam",
      "sre-observability",
      "devops-release",
      "backend-data-engineering",
      "data-governance-privacy"
    ])).toThrow("between 1 and 5");
  });
});
