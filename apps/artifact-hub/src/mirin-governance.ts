import { createHash, createHmac, timingSafeEqual } from "node:crypto";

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
const sensitivePayloadKey = /(api.?key|secret|password|passwd|authorization|cookie|private.?key|access.?token|refresh.?token)/i;
const secretValuePatterns = [
  /-----BEGIN (?:RSA|EC|OPENSSH|PRIVATE) KEY-----/i,
  /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{20,})\b/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/
];

function validatePayloadSafety(value: unknown, depth = 0): void {
  if (depth > 8) throw new Error("payload nesting exceeds 8 levels");
  if (Array.isArray(value)) {
    if (value.length > 100) throw new Error("payload arrays may contain at most 100 items");
    for (const item of value) validatePayloadSafety(item, depth + 1);
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, child] of Object.entries(value)) {
      if (sensitivePayloadKey.test(key)) {
        throw new Error("payload contains a credential-like field name");
      }
      validatePayloadSafety(child, depth + 1);
    }
    return;
  }
  if (typeof value === "string" && secretValuePatterns.some((pattern) => pattern.test(value))) {
    throw new Error("payload appears to contain credential material");
  }
}

export function assessMirinAction(action: MirinAction): MirinPolicyAssessment {
  const actionType = action.actionType.trim();
  const target = action.target.trim();
  if (!/^[a-z][a-z0-9._:-]{1,99}$/i.test(actionType)) throw new Error("actionType must be a stable identifier");
  if (!target || target.length > 240) throw new Error("target must contain between 1 and 240 characters");
  if (!action.payload || typeof action.payload !== "object" || Array.isArray(action.payload)) {
    throw new Error("payload must be a JSON object");
  }
  validatePayloadSafety(action.payload);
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

export interface AegisPrimeAttestation {
  releaseDigest: string;
  decision: "PASS" | "CONDITIONAL" | "FAIL";
  reviewerId: string;
  issuedAt: string;
  signature: string;
}

export interface MirinReleaseEvidence {
  buildPassed: boolean;
  testsPassed: boolean;
  securityReviewed: boolean;
  evidenceDigests: string[];
  releaseCommit: string;
  ciRunId: string;
}

export function createMirinReleaseDigest(input: MirinReleaseEvidence): string {
  const canonical = JSON.stringify({
    policy_version: "mirin-governance-v2",
    build_passed: input.buildPassed,
    tests_passed: input.testsPassed,
    security_reviewed: input.securityReviewed,
    evidence_digests: input.evidenceDigests.map((digest) => digest.toLowerCase()).sort(),
    release_commit: input.releaseCommit.toLowerCase(),
    ci_run_id: input.ciRunId
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export function verifyAegisAttestation(
  attestation: AegisPrimeAttestation,
  releaseDigest: string,
  sharedSecret: string,
  nowMs = Date.now()
): { verified: true; decision: AegisPrimeAttestation["decision"]; reviewerId: string } |
   { verified: false; reason: string } {
  if (sharedSecret.length < 32) return { verified: false, reason: "aegis_shared_secret_missing" };
  if (!/^[a-f0-9]{64}$/i.test(attestation.releaseDigest) || attestation.releaseDigest !== releaseDigest) {
    return { verified: false, reason: "release_digest_mismatch" };
  }
  if (!attestation.reviewerId.trim() || attestation.reviewerId.length > 120) {
    return { verified: false, reason: "reviewer_identity_invalid" };
  }
  const issuedAt = Date.parse(attestation.issuedAt);
  if (!Number.isFinite(issuedAt) || issuedAt > nowMs + 60_000 || issuedAt < nowMs - 15 * 60_000) {
    return { verified: false, reason: "attestation_expired_or_not_yet_valid" };
  }
  if (!/^[a-f0-9]{64}$/i.test(attestation.signature)) {
    return { verified: false, reason: "attestation_signature_invalid" };
  }
  const signedPayload = [attestation.releaseDigest, attestation.decision, attestation.reviewerId, attestation.issuedAt].join("\n");
  const expected = createHmac("sha256", sharedSecret).update(signedPayload).digest();
  const provided = Buffer.from(attestation.signature, "hex");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { verified: false, reason: "attestation_signature_invalid" };
  }
  return { verified: true, decision: attestation.decision, reviewerId: attestation.reviewerId };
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
