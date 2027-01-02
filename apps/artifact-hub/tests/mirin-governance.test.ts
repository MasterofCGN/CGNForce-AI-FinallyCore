import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { assessMirinAction, assessMirinReleaseGate, createMirinReleaseDigest, verifyAegisAttestation } from "../src/mirin-governance.js";

describe("MIRIN v2 governance policy", () => {
  it("allows read-only planning at L1", () => {
    const result = assessMirinAction({ actionType: "inspect.repository", target: "main", environment: "development", payload: {} });
    expect(result.riskTier).toBe("L1");
    expect(result.decision).toBe("ALLOW_PLANNING");
    expect(result.requiresHumanApproval).toBe(false);
  });

  it("requires digest-bound approval for non-production deployment", () => {
    const result = assessMirinAction({ actionType: "deploy.service", target: "staging-api", environment: "staging", payload: { version: "2.0.0" } });
    expect(result.riskTier).toBe("L3");
    expect(result.decision).toBe("REQUIRE_APPROVAL");
    expect(result.actionDigest).toMatch(/^[a-f0-9]{64}$/);
  });

  it("detects destructive operations declared inside payloads", () => {
    const result = assessMirinAction({ actionType: "execute.task", target: "staging-api", environment: "staging", payload: { operation: "delete_records", scope: "customer-data" } });
    expect(result.riskTier).toBe("L3");
    expect(result.decision).toBe("REQUIRE_APPROVAL");
  });

  it("rejects credential-like fields before approval payloads can be persisted", () => {
    expect(() => assessMirinAction({
      actionType: "deploy.service",
      target: "staging-api",
      environment: "staging",
      payload: { nested: { refresh_token: "not-a-real-token" } }
    })).toThrow("credential-like field name");
  });

  it("rejects deeply nested approval payloads", () => {
    const payload = JSON.parse('{"a":{"b":{"c":{"d":{"e":{"f":{"g":{"h":{"i":true}}}}}}}}}') as Record<string, unknown>;
    expect(() => assessMirinAction({
      actionType: "deploy.service",
      target: "staging-api",
      environment: "staging",
      payload
    })).toThrow("nesting exceeds 8 levels");
  });

  it("blocks destructive production actions", () => {
    const result = assessMirinAction({ actionType: "delete.database", target: "production-db", environment: "production", payload: { database: "primary" } });
    expect(result.riskTier).toBe("L4");
    expect(result.decision).toBe("BLOCK");
  });

  it("fails closed when release evidence is absent", () => {
    const result = assessMirinReleaseGate({ buildPassed: true, testsPassed: true, securityReviewed: true, evidenceDigests: [], aegisDecision: "PASS" });
    expect(result.status).toBe("UNVERIFIED");
  });

  it("passes only with complete verified evidence", () => {
    const result = assessMirinReleaseGate({ buildPassed: true, testsPassed: true, securityReviewed: true, evidenceDigests: ["a".repeat(64)], aegisDecision: "PASS" });
    expect(result.status).toBe("PASS");
  });

  it("blocks a rejected or conditional AEGIS decision", () => {
    const result = assessMirinReleaseGate({ buildPassed: true, testsPassed: true, securityReviewed: true, evidenceDigests: ["a".repeat(64)], aegisDecision: "CONDITIONAL" });
    expect(result.status).toBe("BLOCKED");
  });
});

describe("AEGIS PRIME independent release attestation", () => {
  const secret = "aegis-prime-shared-secret-for-tests-2027";
  const evidence = {
    buildPassed: true,
    testsPassed: true,
    securityReviewed: true,
    evidenceDigests: ["a".repeat(64), "b".repeat(64)],
    releaseCommit: "c".repeat(40),
    ciRunId: "53234590799"
  };

  it("binds release evidence to an immutable commit, CI run and digest set", () => {
    const digest = createMirinReleaseDigest(evidence);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(createMirinReleaseDigest({ ...evidence, ciRunId: "53234590798" })).not.toBe(digest);
    expect(createMirinReleaseDigest({ ...evidence, releaseCommit: "d".repeat(40) })).not.toBe(digest);
  });

  it("verifies a signed, fresh AEGIS attestation for the exact release digest", () => {
    const digest = createMirinReleaseDigest(evidence);
    const issuedAt = new Date().toISOString();
    const reviewerId = "aegis-prime/release-reviewer";
    const decision = "PASS" as const;
    const signature = createHmac("sha256", secret).update([digest, decision, reviewerId, issuedAt].join("\n")).digest("hex");
    expect(verifyAegisAttestation({ releaseDigest: digest, decision, reviewerId, issuedAt, signature }, digest, secret)).toEqual({ verified: true, decision: "PASS", reviewerId });
  });

  it("rejects missing secrets, changed digests, tampered signatures and stale attestations", () => {
    const digest = createMirinReleaseDigest(evidence);
    const issuedAt = new Date().toISOString();
    const reviewerId = "aegis-prime/release-reviewer";
    const signature = createHmac("sha256", secret).update([digest, "PASS", reviewerId, issuedAt].join("\n")).digest("hex");
    const attestation = { releaseDigest: digest, decision: "PASS" as const, reviewerId, issuedAt, signature };
    expect(verifyAegisAttestation(attestation, digest, "")).toMatchObject({ verified: false, reason: "aegis_shared_secret_missing" });
    expect(verifyAegisAttestation(attestation, "f".repeat(64), secret)).toMatchObject({ verified: false, reason: "release_digest_mismatch" });
    expect(verifyAegisAttestation({ ...attestation, signature: "0".repeat(64) }, digest, secret)).toMatchObject({ verified: false, reason: "attestation_signature_invalid" });
    const stale = new Date(Date.now() - 16 * 60_000).toISOString();
    const staleSignature = createHmac("sha256", secret).update([digest, "PASS", reviewerId, stale].join("\n")).digest("hex");
    expect(verifyAegisAttestation({ ...attestation, issuedAt: stale, signature: staleSignature }, digest, secret)).toMatchObject({ verified: false, reason: "attestation_expired_or_not_yet_valid" });
  });
});
