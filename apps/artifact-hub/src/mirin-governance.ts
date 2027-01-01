import { createHash } from "node:crypto";

export type MirinRiskTier = "L1" | "L2" | "L3" | "L4";
export type MirinDecision = "ALLOW_PLANNING" | "REQUIRE_APPROVAL" | "BLOCK";

export interface MirinAction {
  actionType: string;
  target: string;
  environment: "development" | "staging" | "production";
  payload: Record<string, unknown>;
}

export interface MirinPolicyAssessment {
  policyVersion: "mirin-governance-v2";
  riskTier: MirinRiskTier;
  decision: MirinDecision;
  actionDigest: string;
  requiresHumanApproval: boolean;
  reasons: string[];
}

const destructivePattern = /delete|destroy|drop|purge|revoke|rotate.?secret|permission|credential|payment|purchase|publish|deploy|release|migration/i;
const productionPattern = /production|prod/i;

export function assessMirinAction(action: MirinAction): MirinPolicyAssessment {
  const actionType = action.actionType.trim();
  const target = action.target.trim();
  if (!/^[a-z][a-z0-9._:-]{1,99}$/i.test(actionType)) throw new Error("actionType must be a stable identifier");
  if (!target || target.length > 240) throw new Error("target must contain between 1 and 240 characters");
  if (!action.payload || typeof action.payload !== "object" || Array.isArray(action.payload)) {
    throw new Error("payload must be a JSON object");
  }
  const serialized = JSON.stringify(action.payload);
  if (serialized.length > 30000) throw new Error("payload must not exceed 30000 serialized characters");

  const digestInput = JSON.stringify({
    action_type: actionType,
    target,
    environment: action.environment,
    payload: action.payload
  });
  const actionDigest = createHash("sha256").update(digestInput).digest("hex");
  const destructive = destructivePattern.test(`${actionType} ${target} ${serialized}`);
  const production = action.environment === "production" || productionPattern.test(target);
  const reasons: string[] = [];
  let riskTier: MirinRiskTier = "L1";
  let decision: MirinDecision = "ALLOW_PLANNING";

  if (destructive && production) {
    riskTier = "L4";
    decision = "BLOCK";
    reasons.push("Destructive or privileged action targets production; MIRIN cannot authorize this action.");
    reasons.push("Require a separately governed release executor, independent security review and explicit owner approval.");
  } else if (destructive || production) {
    riskTier = "L3";
    decision = "REQUIRE_APPROVAL";
    reasons.push(destructive ? "Action changes data, permissions, credentials, publishing or deployment state." : "Action targets a production environment.");
    reasons.push("Approval must be bound to this exact action digest, target and environment.");
  } else if (/write|update|create|modify|dispatch|run/i.test(actionType)) {
    riskTier = "L2";
    decision = "ALLOW_PLANNING";
    reasons.push("Non-production state-changing work is allowed for planning; execution remains subject to the target service's authorization.");
  } else {
    reasons.push("Read-only or analysis action.");
  }

  return {
    policyVersion: "mirin-governance-v2",
    riskTier,
    decision,
    actionDigest,
    requiresHumanApproval: decision !== "ALLOW_PLANNING",
    reasons
  };
}

export function assessMirinReleaseGate(input: {
  buildPassed: boolean;
  testsPassed: boolean;
  securityReviewed: boolean;
  evidenceDigests: string[];
  aegisDecision: "PASS" | "CONDITIONAL" | "FAIL" | "UNVERIFIED";
}): { status: "PASS" | "BLOCKED" | "UNVERIFIED"; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.buildPassed) reasons.push("Build evidence is missing or failed.");
  if (!input.testsPassed) reasons.push("Required automated test evidence is missing or failed.");
  if (!input.securityReviewed) reasons.push("Independent security review is missing.");
  if (!input.evidenceDigests.length || input.evidenceDigests.some((digest) => !/^[a-f0-9]{64}$/i.test(digest))) {
    reasons.push("Evidence digests are missing or invalid.");
  }
  if (input.aegisDecision === "FAIL") reasons.push("AEGIS PRIME rejected the release.");
  if (input.aegisDecision === "CONDITIONAL") reasons.push("AEGIS PRIME returned conditional approval.");
  if (input.aegisDecision === "UNVERIFIED") reasons.push("AEGIS PRIME evidence review is unverified.");
  if (input.aegisDecision === "FAIL" || input.aegisDecision === "CONDITIONAL") {
    return { status: "BLOCKED", reasons };
  }
  if (reasons.length) return { status: "UNVERIFIED", reasons };
  return { status: "PASS", reasons: ["All declared MIRIN release evidence gates passed."] };
}
