# CGNForce AI FinallyCore

**Modular AI Platform · Command Deck · BaeMoo AI · 19 AI Workforce Profiles**

คู่มือนี้ครอบคลุมการติดตั้ง Windows EXE, Android APK, การเชื่อมต่อ API กลาง และการอัปเดตโปรแกรมจากภายในแอป

## เลือกวิธีติดตั้ง

| อุปกรณ์ | ไฟล์ | วิธีติดตั้ง |
|---|---|---|
| Windows 10/11 x64 | CGNForce-AI-FinallyCore-Setup-0.6.3-x64.exe | ดาวน์โหลดแล้วเปิด Installer |
| Android 12+ | CGNForce-AI-FinallyCore-debug.apk | ดาวน์โหลด APK แล้วติดตั้งผ่าน Android Package Installer |
| Web | Control Deck deployment | เปิด URL ของระบบที่ deploy ไว้ |

> เวอร์ชันชุดปรับปรุงนี้: **0.6.3** — Neon Cat identity, Command Deck UI refresh และไอคอนแอปชุดใหม่ ไฟล์ติดตั้ง Stable จะเผยแพร่เมื่อ Release workflow สร้าง GitHub Release สำเร็จ

## ติดตั้งบน Android (รวม Infinix XOS / Android 12)

1. เปิดหน้า [Build Android APK – GitHub Actions](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/actions/workflows/build-mobile.yml)
2. เลือก workflow run ล่าสุดที่สถานะ **Success** จาก tag หรือการสั่ง workflow_dispatch
3. เลื่อนลงไปที่ **Artifacts** แล้วดาวน์โหลด CGNForce-AI-FinallyCore-Android-APK
4. แตกไฟล์ ZIP ที่ดาวน์โหลด จะได้ไฟล์ APK (workflow นี้เป็น Debug APK สำหรับทดสอบ; ไฟล์ Release ที่ลงลายเซ็นจะอยู่ใน GitHub Releases หลังตั้งค่า Android signing secrets ครบ)
5. แตะไฟล์ APK แล้วเลือก **Package Installer → Install**
6. หาก Android ถามเรื่องแหล่งที่ไม่รู้จัก ให้เปิดอนุญาตเฉพาะแอปที่ใช้เปิดไฟล์ (เช่น Chrome หรือ Files) แล้วกลับมาติดตั้งอีกครั้ง จากนั้นปิดสิทธิ์ดังกล่าวได้
7. เปิด CGNForce AI FinallyCore จากหน้า Apps

### กรณี Infinix XOS 10.6 / Android 12
- หากแตะ APK แล้วไม่เริ่มติดตั้ง ให้เปิด File Manager → Downloads → แตะ APK อีกครั้ง
- หากขึ้นข้อความบล็อกการติดตั้ง ให้เข้า Settings → App Management / Special app access → Install unknown apps แล้วอนุญาตแอป Files ที่ใช้เปิด APK (ชื่อเมนูอาจต่างกันตาม XOS)
- หากขึ้น **App not installed** หรือ **Package conflicts with an existing package** ให้ตรวจว่ามี CGNForce รุ่นเก่าติดตั้งอยู่หรือไม่ และตรวจพื้นที่ว่าง
- หากขึ้น **App not installed because the package appears to be invalid** ให้ดาวน์โหลด ZIP ใหม่ แตกไฟล์ใหม่ และติดตั้ง APK จาก ZIP โดยตรง
- ถ้าระบบแจ้ง **signature conflict** ระหว่าง Debug APK คนละ build ต้องจด API URL ที่ตั้งไว้ก่อน แล้วถอนการติดตั้งรุ่น Debug เก่าเพื่อติดตั้งใหม่ การถอนการติดตั้งจะล้างข้อมูลภายในแอป

ไม่แนะนำให้ปิด Play Protect หรือปิดระบบความปลอดภัยทั้งเครื่องเพื่อฝืนติดตั้ง

## ติดตั้งบน Windows (.exe)

1. เปิดหน้า [Build Windows Desktop – GitHub Actions](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/actions/workflows/build-desktop.yml)
2. เลือก workflow run ล่าสุดที่สถานะ **Success** จาก tag หรือการสั่ง workflow_dispatch
3. ดาวน์โหลด Artifact CGNForce-AI-FinallyCore-Windows-x64 แล้วแตก ZIP
4. เปิดไฟล์ CGNForce-AI-FinallyCore-Setup-<version>-x64.exe
5. ทำตามขั้นตอน Installer และเปิดโปรแกรมจาก Desktop shortcut หรือ Start Menu

หาก Windows SmartScreen แสดงคำเตือน ให้ตรวจสอบแหล่งดาวน์โหลดและความถูกต้องของไฟล์ก่อนตัดสินใจ ไม่ควรปิด SmartScreen ทั้งระบบ

## ติดตั้งและรันจาก Source บน Windows

ข้อกำหนด: Windows 10/11 x64, Git, Docker Desktop + WSL2, Node.js 20+, Python 3.10+ และอินเทอร์เน็ต

~~~powershell
git clone https://github.com/MasterofCGN/CGNForce-AI-FinallyCore.git
Set-Location CGNForce-AI-FinallyCore
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\install-windows.ps1
~~~

Installer เตรียม secrets ในเครื่องและเริ่มบริการ Docker ตามสคริปต์ จากนั้นเจ้าของระบบต้องกำหนดค่า Supabase และ provider credentials ในไฟล์ .env ของ Server เอง ห้ามส่ง secrets เหล่านี้เข้า GitHub หรือใส่ใน APK/EXE

## เชื่อมต่อ API หลังติดตั้ง (ตั้งค่าต่ออุปกรณ์)

1. เปิด CGNForce → **Settings & Connections**
2. ไปที่ **API Base URL / Change API** แล้วใส่ HTTPS URL ของ CGN AI Center เช่น https://api.example.com
3. กดบันทึกและทดสอบการเชื่อมต่อ
4. กด **ตั้งค่า Access Token** แล้วใส่ Supabase user access token ของบัญชีที่ได้รับอนุญาต
5. กลับหน้า Dashboard แล้วกดเชื่อมต่อ/รีเฟรชสถานะ

**ข้อสำคัญ**
- Android ต้องใช้ HTTPS API URL ที่เข้าถึงได้จากอินเทอร์เน็ตหรือ VPN ขององค์กร ห้ามใช้ localhost เพราะหมายถึงตัวมือถือเอง
- Windows ใช้ local proxy ไป http://127.0.0.1:3000 ได้เมื่อ Backend ทำงานบนเครื่องเดียวกัน; ถ้าเป็น Server กลางให้ใช้ HTTPS URL เดียวกับมือถือ
- SUPABASE_SERVICE_ROLE_KEY, database password และ AI Provider API keys ต้องอยู่ในไฟล์ .env ฝั่ง Server เท่านั้น ห้ามใส่ในช่อง Access Token
- ฝั่ง API ต้องอนุญาต CORS origin ของแอป Android (https://localhost, capacitor://localhost, http://localhost ตาม build ที่ใช้) และเปิด HTTPS reverse proxy ให้ถูกต้อง
- การติดตั้ง Client ไม่ได้ติดตั้ง Backend, PostgreSQL, n8n หรือ AI Workers ให้อัตโนมัติ

ดูขั้นตอน Server กลางแบบละเอียดที่ [Central Setup Guide (ภาษาไทย)](docs/CENTRAL_SETUP_TH.md)

## อัปเดตโปรแกรมจากในแอป

เปิด **Settings & Connections → Version & Update Center** แล้วกดตรวจสอบเวอร์ชันล่าสุด โปรแกรมอ่านข้อมูลจาก GitHub Releases และเปิดดาวน์โหลดไฟล์ตามแพลตฟอร์ม ผู้ใช้ต้องยืนยันการติดตั้งกับ Windows/Android เอง การอัปเดต Client ไม่ได้อัปเดต Backend โดยอัตโนมัติ

ดู [คู่มือ Version & Update Center](docs/VERSION_UPDATE_CENTER_TH.md) และ [CHANGELOG](CHANGELOG.md)

## Build packages yourself

ข้อกำหนดเพิ่มเติม: Python 3.10+ (สคริปต์ติดตั้ง Pillow เพื่อสร้างไอคอน), Node.js 20+; Android ต้องมี JDK 21 และ Android SDK พร้อมตั้ง ANDROID_HOME

~~~powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\build-desktop.ps1
.\scripts\build-mobile.ps1
~~~

- Windows installer: dist/desktop/CGNForce-AI-FinallyCore-Setup-0.6.3-x64.exe
- Android debug APK: dist/mobile/CGNForce-AI-FinallyCore-debug.apk

ดู [Build and packaging guide](docs/BUILD_PACKAGING_TH.md). GitHub Actions สร้าง Windows installer และ Android Debug APK เป็น workflow artifacts สำหรับทดสอบ (retention 14 วัน); Stable Release ใช้ tag vX.Y.Z และ Publish CGNForce Release workflow โดยต้องตั้ง Android signing secrets ครบก่อน

---
## Local endpoints

- Artifact Hub: http://localhost:3001
- CGN AI Center: http://localhost:3000 (or CGN_AI_CENTER_PORT)
- n8n: http://localhost:5678

Read [Thai local deployment guide](docs/LOCAL_RUN_TH.md), [AI Workforce architecture](docs/AI_WORKFORCE_TH.md), [free-tier AI runtime](docs/AI_RUNTIME_FREE_TIER_TH.md), [project skill integration](docs/PROJECT_SKILLS_INTEGRATION_TH.md), and [upload guide](docs/UPLOAD_GUIDE_TH.md).

## Domain workers

Operational guide: [docs/DOMAIN_WORKERS_TH.md](docs/DOMAIN_WORKERS_TH.md). CGNMeta, CGNFlow, CGNReel and Feline Universe run as authenticated, persistent Docker worker services with FFmpeg media processing and signed AI Center callbacks.

## MIRIN Full System v2.0.0

MIRIN orchestration, agent governance, security boundaries and activation gates: [MIRIN Full System v2.0.0 integration record](docs/architecture/MIRIN_FULLSYSTEM_V2_ACTIVATION.md). Runtime activation remains evidence-gated; documentation alone does not deploy services or register live agents.

## Architecture

- apps/cgn-ai-center: Fastify API gateway, authentication, idempotent job dispatch and signed callbacks.
- apps/artifact-hub: Express API, PostgreSQL artifact catalog, version history, RBAC and AI Workforce runtime.
- apps/control-panel: responsive operator Command Deck with workforce registry and execution monitoring.
- apps/baemoo-ai: companion AI workspace.
- packages/worker-runtime: signed worker callback utilities.
- workers/*: domain worker adapters.
- workflows/n8n: importable automation workflow definitions.
- .agents/skills and skills/registry.json: repository-native Mirin, Chief Analyst Engineer and Fullbuild Promax skill definitions.

The 19 runtime profiles include 16 domain specialists plus Mirin, Chief Analyst Engineer and Fullbuild Promax. Roles are disabled by default. Real inference requires server-side provider credentials, explicit provider-data approval, enabled worker and owner/admin profile activation.

## Verification

~~~bash
npm ci
npm run build
npm run typecheck
npm test
docker compose config --quiet
~~~

The CI pipeline additionally builds both API images and runs PostgreSQL, health and authorization smoke tests. See GitHub Actions for current evidence.

## Security and capability boundary

Never commit .env, Supabase service-role keys, JWT secrets, OAuth tokens or provider credentials. Use HTTPS, restricted CORS and a secret manager for hosted APIs. Desktop EXE and Android APK package the operator UI; they do not bundle or deploy backend infrastructure. Worker adapters are not video-generation or social-publishing providers. n8n workflows must be imported/configured/activated by an authorized operator.

## Central first-run setup

Configure the central server once for Android APK, Windows EXE and Web clients. See [Central Setup Guide (Thai)](docs/CENTRAL_SETUP_TH.md) and run scripts/setup-cgn.ps1 from the repository root on the server.

## Brand assets

- apps/control-panel/public/cgnforce-mark.svg — app mark and favicon.
- apps/control-panel/public/cgnforce-wordmark.svg — horizontal product wordmark.
- desktop-app/assets/cgnforce-icon-256.png — 256×256 master icon used by Electron Builder and Android launcher generation.

## Version history and in-app updates

Current app version: **0.6.3**. Open **Settings & Connections → Version & Update Center** to check GitHub Releases, view release notes, and download the Windows EXE or Android APK for the current device. See [Thai update and signing guide](docs/VERSION_UPDATE_CENTER_TH.md) and [Changelog](CHANGELOG.md).
### Operations & integration telemetry

- Workforce heartbeat telemetry: `/api/workforce/status` reports per-worker heartbeat age, effective online/offline status, the 45-second freshness threshold, online worker count and stale worker count. The Control Deck Operations panel surfaces stale-worker alerts; this is observability only and does not restart or terminate workers.
- `GET /api/v1/integrations/n8n/health` is an authenticated, read-only probe. It derives the n8n `/healthz` endpoint from `N8N_WEBHOOK_URL`; it reports configuration and reachability only and never triggers a workflow.
- System Monitor displays the n8n probe alongside Supabase and domain-worker health.
- Job Control summarizes the latest 50 returned jobs by queued, running, succeeded, failed, and dead-letter status. Stale-running alerts use `updated_at` (or `created_at` if absent) and a 15-minute threshold. These UI counts describe the current result window, not an unbounded database aggregate.

- Operator retry: `POST /api/v1/jobs/:id/retry` requires write authorization and accepts only `failed` or `dead_letter` jobs. A conditional status update prevents duplicate concurrent retries, retries are capped at 10, n8n dispatch uses the original idempotency key and signed payload, dispatch failure restores `failed`, and successful requests are audit logged.
- Queue and worker recovery actions remain intentionally separate from monitoring; no automatic replay is triggered by viewing alerts.

## AI workforce activation gates

The authenticated Artifact Hub endpoint `GET /api/workforce/status` now returns `activation_state`, `activation_blockers`, and `workforce_ready` in addition to the existing provider, worker heartbeat, queue, and specialist telemetry. The activation blockers are explicit machine-readable reasons: `provider_not_configured`, `provider_data_not_approved`, `agent_worker_disabled`, `worker_heartbeat_missing`, and `no_enabled_specialists`.

A worker or specialist must not be enabled merely to make the dashboard green. The worker requires a successful live provider probe, approved provider data handling for the data classification, and a healthy heartbeat after restart. Specialist profiles are enabled individually by an authorized owner/admin after review; verify a low-risk run, result, and audit event before expanding. Domain workers also require their own configured health URL and a ready response. This status endpoint is read-only and does not activate services or change database records.

## Workforce priority scheduler

Workforce submissions accept an integer `priority` from 0 to 100 (default 50). The value is persisted on both the parent workforce run and each sequential specialist step. The worker claims eligible runs using effective priority with aging: one priority point per five minutes waiting, capped at 100, then `created_at ASC, step_index ASC` with PostgreSQL `FOR UPDATE SKIP LOCKED`, preserving safe concurrent claiming and specialist dependency ordering. Existing records are migrated with priority 50. Priority is a scheduling preference, not an authorization override: provider, data approval, worker health, specialist enablement, per-user limits, idempotency and governance gates remain in force. Priority 100 does not bypass approval or allow destructive actions. Workforce status also reports high/low priority backlog counts, highest queued priority, backlog older than 15 minutes and oldest queue age for operator visibility.


## AI Provider failover

The Artifact Hub specialist runtime supports one explicitly configured fallback provider. Configure `AI_PROVIDER_FALLBACK_BASE_URL`, `AI_PROVIDER_FALLBACK_API_KEY` and `AI_PROVIDER_FALLBACK_MODEL` together, then set `AI_PROVIDER_FALLBACK_DATA_APPROVED=true` only after separately reviewing and approving the same task/context data for that provider. Fallback is attempted only for retryable primary failures (network/timeouts, HTTP 408/409/425/429 and 5xx); validation, authentication/configuration and malformed-response errors do not trigger failover. The fallback is not a silent provider substitution: its returned model and usage are recorded with the run. Both providers must be HTTPS in production, credentials remain server-side, and no fallback is configured by default.


## AEGIS PRIME independent release attestation

The MIRIN release-gate endpoint does not trust a client-supplied AEGIS decision. It binds build/test/security declarations, evidence digests, the Git commit SHA and CI run ID into one SHA-256 release digest. AEGIS PRIME must sign that exact digest with the server-only `AEGIS_PRIME_SHARED_SECRET` using HMAC-SHA256 over `releaseDigest\ndecision\nreviewerId\nissuedAt`. Attestations expire after 15 minutes, with at most 60 seconds of future clock skew. Missing attestations leave the release `UNVERIFIED`; invalid signatures are rejected. The shared secret belongs only to the independent AEGIS evaluator and Artifact Hub server, never the Control Deck, APK or EXE.


## PostgreSQL + n8n backup and restore

Run from the repository root on a Windows host with PowerShell 7, Docker Desktop and the matching `.env`:

```powershell
pwsh -NoProfile -File .\\scripts\\backup-cgn.ps1 -Destination .\\backups
pwsh -NoProfile -File .\\scripts\\restore-cgn.ps1 -BackupDirectory .\\backups\\<timestamp> -ConfirmOverwrite -SafetyBackupDestination .\\backups\\pre-restore
```

Backups contain a PostgreSQL custom-format dump, an n8n persistent-volume archive and an atomic JSON manifest with application version, Git commit, backup ID and SHA-256 checksums. Restore validates both checksums and the n8n tar archive, checks the database target, runs `pg_restore --list` before stopping services, creates a fresh safety backup automatically, restores PostgreSQL and n8n, verifies required Artifact Hub/BaeMoo tables, and checks Artifact Hub, AI Center and n8n health endpoints. Keep backups encrypted and off-host; `-IncludeEnvironmentFile` explicitly includes private secrets and should be avoided unless required. A successful script run is not a substitute for a scheduled isolated restore drill.


The AI runtime PowerShell probe is intentionally not run during ordinary CI. It requires a real HTTPS provider, explicit provider-data approval and a valid key. Persistent worker activation additionally requires `-EnableWorker -ConfirmWorkerActivation`; do not use those switches until the owner approves provider data handling and the provider probe succeeds.


### Tool Broker (allowlisted utility runtime)

The internal `@cgn/tool-broker` service exposes only four deterministic operations (`text.analyze`, `json.validate`, `sha256.digest`, `url.parse`) through the authenticated Artifact Hub endpoint `POST /api/tools/execute`. It runs privately in a hardened, resource-limited container. It does not execute shell commands or arbitrary model-generated code. Configure a random `CGN_TOOL_BROKER_SECRET` of at least 32 characters in the server-side `.env`; the broker has no published host port. See `apps/tool-broker/README.md`.


### Notification Center

Artifact Hub persists user-scoped notifications in PostgreSQL. `GET /api/notifications`, `POST /api/notifications/:id/read` and `POST /api/notifications/read-all` require an authenticated account and never expose another user's inbox. AI Workforce queue and MIRIN approval events create notifications. The Control Deck renders the unread count and read controls. Notifications expire after 90 days; external email/push/SMS delivery adapters are not enabled by this module.
