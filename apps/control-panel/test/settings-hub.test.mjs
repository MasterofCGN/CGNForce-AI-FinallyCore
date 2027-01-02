import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const javascript = readFileSync(new URL("../public/control-panel.js", import.meta.url), "utf8");
const stylesheet = readFileSync(new URL("../public/control-panel.css", import.meta.url), "utf8");
const artifactHub = readFileSync(new URL("../../artifact-hub/src/server.ts", import.meta.url), "utf8");
const compose = readFileSync(new URL("../../../docker-compose.yml", import.meta.url), "utf8");
const artifactWorker = readFileSync(new URL("../../artifact-hub/src/agent-worker.ts", import.meta.url), "utf8");
const backupScript = readFileSync(new URL("../../../scripts/backup-cgn.ps1", import.meta.url), "utf8");
const restoreScript = readFileSync(new URL("../../../scripts/restore-cgn.ps1", import.meta.url), "utf8");
const aiRuntimeTestScript = readFileSync(new URL("../../../scripts/test-ai-runtime.ps1", import.meta.url), "utf8");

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


describe("AI Workforce bulk activation control", () => {
  it("renders the guarded activation action for authorized administrators", () => {
    expect(html).toContain('id="workforce-enable-all"');
    expect(javascript).toContain('!state.workforceIdentity.can_manage');
    expect(javascript).toContain('window.confirm("เปิดใช้งาน Specialist ทั้งหมด');
  });

  it("calls the server-side guarded activation endpoint and refreshes registry state", () => {
    expect(javascript).toContain('/api/v1/agents/enable-all-approved');
    expect(javascript).toContain('await loadWorkforce()');
  });
});


describe("domain worker health visibility", () => {
  it("loads domain worker health independently from specialist runtime status", () => {
    expect(javascript).toContain('api("/api/v1/workers/health")');
    expect(javascript).toContain('Promise.allSettled');
    expect(javascript).toContain('" · DOMAIN " + domainReady + "/" + domainTotal');
  });
});


describe("unified mobile Program Center", () => {
  it("includes core workspaces and BaeMoo in the single APK entry point", () => {
    for (const moduleName of ["CGNFlow", "CGNMeta", "CGNReel", "Feline Universe", "BaeMoo AI", "MIRIN & AI Workforce", "CGN AI Center", "Artifact Hub"]) {
      expect(html).toContain(moduleName);
    }
    expect(html).toContain('id="page-programs"');
    expect(html).toContain('data-page="programs"');
    expect(html).toContain('./baemoo-ai/');
  });

  it("provides authenticated host integrations for MultiPhone, resource metrics and media QC", () => {
    for (const service of ["multiphone", "resource", "media-qc"]) {
      expect(html).toContain('id="' + service + '-url"');
      expect(html).toContain('id="' + service + '-token"');
    }
    expect(javascript).toContain('"/api/devices"');
    expect(javascript).toContain('"/api/metrics"');
    expect(javascript).toContain('"/api/qc"');
    expect(javascript).toContain("AbortSignal.timeout(12000)");
    expect(javascript).toContain('sessionStorage.setItem("cgn.host."');
  });

  it("rejects insecure remote host URLs and weak host tokens", () => {
    expect(javascript).toContain('ต้องใช้ HTTPS URL');
    expect(javascript).toContain('credential.length < 32');
    expect(javascript).toContain('redirect: "error"');
  });
});


describe("AI Image Studio and PetTransform workspaces", () => {
  it("registers both studios in the Creative Studio catalog and Program Center", () => {
    for (const studio of ["ai-image-studio", "cgnpettransform"]) {
      expect(javascript).toContain('id:"' + studio + '"');
      expect(html).toContain('data-open-studio="' + studio + '"');
    }
    expect(javascript).toContain('"ai_image.generate"');
    expect(javascript).toContain('"ai_image.edit"');
    expect(javascript).toContain('"pet_transform.image"');
    expect(javascript).not.toContain('"pet_transform.video"');
  });

  it("registers publishing telemetry and grooming integration with honest capability boundaries", () => {
    expect(javascript).toContain('slug: "publish-telemetry"');
    expect(javascript).toContain('slug: "grooming-bridge"');
    expect(javascript).toContain("ยังไม่รายงานยอดเข้าถึงหรือ conversion");
    expect(javascript).toContain("ยังไม่ส่งข้อมูลไปยังระบบคู่ค้า");
  });
});


describe("operations module launchers", () => {
  it("exposes Publish Telemetry and Grooming Bridge from the Program Center", () => {
    expect(html).toContain("<strong>Publish Telemetry</strong>");
    expect(html).toContain("<strong>Grooming Bridge</strong>");
    expect(html).toContain('data-open-page="jobs"');
    expect(html).toContain('data-open-page="settings"');
  });
});


describe("AI Workforce activation readiness contract", () => {
  it("exposes machine-readable blockers without activating workers as a side effect", () => {
    expect(artifactHub).toContain('activation_state: activationBlockers.length === 0 ? "ready" : "blocked"');
    expect(artifactHub).toContain("activation_blockers: activationBlockers");
    expect(artifactHub).toContain("workforce_ready: activationBlockers.length === 0");
    for (const blocker of ["provider_not_configured", "provider_data_not_approved", "agent_worker_disabled", "worker_heartbeat_missing", "no_enabled_specialists"]) {
      expect(artifactHub).toContain('"' + blocker + '"');
    }
  });

  it("surfaces activation state and blocker reasons in the Workforce runtime banner", () => {
    expect(javascript).toContain('runtime.activation_blockers');
    expect(javascript).toContain('ACTIVATION BLOCKED');
    expect(javascript).toContain('" · Blockers: " + blockers.join(", ")');
  });
});


describe("AI Workforce priority scheduler", () => {
  const artifactDb = readFileSync(new URL("../../artifact-hub/src/db.ts", import.meta.url), "utf8");
  const artifactServer = readFileSync(new URL("../../artifact-hub/src/server.ts", import.meta.url), "utf8");
  const artifactWorker = readFileSync(new URL("../../artifact-hub/src/agent-worker.ts", import.meta.url), "utf8");

  it("persists bounded priority on workforce and specialist run records", () => {
    expect(artifactDb).toContain("priority INTEGER NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100)");
    expect(artifactDb).toContain("ALTER TABLE ai_agent_runs ADD COLUMN IF NOT EXISTS priority");
    expect(artifactServer).toContain("priority: z.number().int().min(0).max(100).default(50)");
    expect(artifactServer).toContain("planned_agents,priority,status");
    expect(artifactServer).toContain("context,priority,status,max_attempts");
  });

  it("includes priority in idempotency and claims work by priority with safe row locking", () => {
    expect(artifactServer).toContain("priority: parsed.data.priority");
    expect(artifactWorker).toContain("LEAST(100,run.priority + floor(EXTRACT(EPOCH FROM (now()-run.created_at))/300)::integer) DESC");
    expect(artifactWorker).toContain("FOR UPDATE OF run SKIP LOCKED");
  });

  it("exposes an operator priority selector and sends it with workforce submissions", () => {
    expect(html).toContain('id="workforce-priority"');
    expect(javascript).toContain('priority: Number($("#workforce-priority").value)');
  });
});


describe("AI Workforce priority queue telemetry", () => {
  it("reports queued priority bands and highest pending priority", () => {
    expect(artifactHub).toContain("high_priority_queued");
    expect(artifactHub).toContain("low_priority_queued");
    expect(artifactHub).toContain("highest_queued_priority");
    expect(javascript).toContain("runtime.queue?.high_priority_queued");
    expect(javascript).toContain("runtime.queue?.highest_queued_priority");
  });
});


describe("MIRIN priority queue status", () => {
  it("returns and renders priority metrics in MIRIN status", () => {
    expect(artifactHub).toContain("high_priority_queued");
    expect(artifactHub).toContain("highest_queued_priority");
    expect(javascript).toContain('[queue.high_priority_queued ?? 0, "High priority"]');
    expect(javascript).toContain('[queue.highest_queued_priority ?? "—", "Highest priority"]');
  });
});


describe("priority aging and queue starvation telemetry", () => {
  it("ages waiting work by one priority point every five minutes, capped at 100", () => {
    expect(artifactWorker).toContain("LEAST(100,run.priority + floor(EXTRACT(EPOCH FROM (now()-run.created_at))/300)::integer)");
    expect(artifactWorker).toContain("FOR UPDATE OF run SKIP LOCKED");
  });

  it("reports queued work older than fifteen minutes and the oldest queue age", () => {
    expect(artifactHub).toContain("queued_over_15m");
    expect(artifactHub).toContain("oldest_queued_age_seconds");
    expect(javascript).toContain("runtime.queue?.queued_over_15m");
    expect(javascript).toContain('[queue.queued_over_15m ?? 0, "Queued >15m"]');
  });
});


describe("priority backlog visibility", () => {
  it("reports low-priority work in both workforce and MIRIN dashboards", () => {
    expect(artifactHub).toContain("low_priority_queued");
    expect(javascript).toContain("runtime.queue?.low_priority_queued");
    expect(javascript).toContain('[queue.low_priority_queued ?? 0, "Low priority"]');
  });
});


describe("AI provider failover telemetry", () => {
  it("reports fallback configuration without exposing provider credentials", () => {
    expect(artifactHub).toContain("provider_fallback_configured: providerFallbackConfigured");
    expect(javascript).toContain("runtime.provider_fallback_configured");
    expect(javascript).toContain("Primary + approved fallback configured");
    expect(javascript).toContain("FALLBACK READY");
  });
});


describe("MIRIN independent AEGIS release gate", () => {
  it("binds the gate to a commit and CI run and rejects client-supplied AEGIS decisions", () => {
    expect(artifactHub).toContain("createMirinReleaseDigest(releaseEvidence)");
    expect(artifactHub).toContain("verifyAegisAttestation(");
    expect(artifactHub).toContain('release_commit: z.string().regex');
    expect(artifactHub).toContain('ci_run_id: z.string().regex');
    expect(artifactHub).toContain('= "UNVERIFIED"');
    expect(artifactHub).toContain('return res.status(403).json({');
    expect(artifactHub).not.toContain('aegis_decision: z.enum');
    expect(artifactHub).toContain('aegis_attestation_verified: aegisAttestationVerified');
  });
});

describe("container secret wiring", () => {
  it("passes optional fallback and AEGIS secrets only to the Artifact Hub service", () => {
    const artifactHubService = compose.split("\n  cgn-ai-center:")[0];
    expect(artifactHubService).toContain("AI_PROVIDER_FALLBACK_BASE_URL:");
    expect(artifactHubService).toContain("AI_PROVIDER_FALLBACK_API_KEY:");
    expect(artifactHubService).toContain("AI_PROVIDER_FALLBACK_MODEL:");
    expect(artifactHubService).toContain("AI_PROVIDER_FALLBACK_DATA_APPROVED:");
    expect(artifactHubService).toContain("AEGIS_PRIME_SHARED_SECRET:");
  });
});

describe("backup and restore integrity contracts", () => {
  it("writes a provenance manifest atomically and verifies both backup checksums", () => {
    expect(backupScript).toContain("database_sha256");
    expect(backupScript).toContain("n8n_sha256");
    expect(backupScript).toContain("Move-Item -LiteralPath $manifestTempPath");
    expect(backupScript).toContain("Backup manifest could not be verified after writing");
    expect(backupScript).toContain("PostgreSQL backup checksum verification failed");
    expect(backupScript).toContain("n8n backup checksum verification failed");
    expect(backupScript).toContain('$servicesToQuiesce = @(');
    expect(backupScript).toContain('"artifact-hub"');
    expect(backupScript).toContain('"cgn-ai-center"');
    expect(backupScript).toContain('"n8n"');
    expect(backupScript).toContain('Invoke-Docker (@("compose", "stop") + $quiescedServices)');
    expect(backupScript).toContain('Invoke-Docker (@("compose", "start") + $quiescedServices)');
    expect(backupScript).toContain('n8n_stopped_for_snapshot = ($quiescedServices -contains "n8n")');
    expect(backupScript).toContain('finally {');
    expect(backupScript).toContain('snapshot_consistency = "application-writers-stopped-during-postgresql-and-n8n-snapshots"');
    expect(backupScript).toContain("quiesced_services = @($quiescedServices)");
    expect(backupScript).toContain("Docker worker queue volumes and external Supabase data are not included.");
  });

  it("preflights restores, creates a safety backup and verifies restored services", () => {
    expect(restoreScript).toContain("[switch]$ConfirmOverwrite");
    expect(restoreScript).toContain("$SafetyBackupDestination");
    expect(restoreScript).toContain("pg_restore --list");
    expect(restoreScript).toContain("Creating a fresh safety backup before overwriting current data");
    expect(restoreScript).toContain("to_regclass('public.baemoo_conversations')");
    expect(restoreScript).toContain("n8n-data.tar.gz");
    expect(restoreScript).toContain("/healthz");
  });
});

describe("AI runtime PowerShell activation safety", () => {
  it("requires a separate confirmation before changing the worker-enabled setting", () => {
    expect(aiRuntimeTestScript).toContain("[switch]$ConfirmWorkerActivation");
    expect(aiRuntimeTestScript).toContain("$EnableWorker -and -not $ConfirmWorkerActivation");
    expect(aiRuntimeTestScript).toContain("AI_PROVIDER_DATA_APPROVED");
    expect(aiRuntimeTestScript).toContain("Secret values are never printed");
    expect(aiRuntimeTestScript).toContain("AI_AGENT_WORKER_ENABLED");
  });
});
