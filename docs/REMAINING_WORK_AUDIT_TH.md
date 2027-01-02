# CGNForce-AI-FinallyCore — Engineering Completion & Release Readiness Audit

วันที่อัปเดต: 2027-01-02  
Integration PR: #57 — `feat/ai-workforce-safe-bulk-activation-20270102`  
PR head: ติดตามจาก live PR #57 (branch นี้มีการ push ต่อเนื่อง)  
Base: `main` — PR mergeable แล้ว แต่ยังไม่ merge

เอกสารนี้แยก **มี source code**, **ผ่าน automated CI**, **เชื่อมต่อบริการจริง**, และ **พร้อม production** ออกจากกันอย่างชัดเจน การมี UI หรือมี worker source ไม่ถือว่า provider ภายนอกทำงานจริง

## 1. สิ่งที่มี source code และหลักฐานตรวจแล้ว

| ระบบ | สถานะล่าสุด | ข้อจำกัดที่ยังต้องระวัง |
|---|---|---|
| MIRIN governance v2 | มี policy assessment, digest-bound approval queue, requester self-approval denial, secret-field rejection และ production destructive-action block | ยังไม่มี production executor ที่ได้รับอนุมัติให้รันคำสั่ง destructive |
| AEGIS PRIME release gate | เพิ่ม release digest ที่ผูก build/test/security flags, evidence digests, Git commit SHA และ CI run ID; ตรวจ HMAC-SHA256 attestation, reviewer identity และอายุ 15 นาที | ยังไม่ตั้งค่า `AEGIS_PRIME_SHARED_SECRET` หรือเชื่อม evaluator แยก จึงต้องคงสถานะ UNVERIFIED จนกว่าจะมี attestation จริง |
| AI Workforce | มี 19 specialist profiles, sequential handoff, activation blockers, priority 0–100, priority aging ทุก 5 นาที, SKIP LOCKED และ queue age/backlog telemetry | live domain workers ยัง disabled; ห้าม bulk enable ก่อน provider credentials, endpoint, heartbeat และ data approval ผ่าน |
| AI Provider failover | รองรับ primary → fallback เมื่อ network/timeout/408/409/425/429/5xx; บันทึก model/usage ของ provider ที่ตอบกลับ | fallback ปิดโดยค่าเริ่มต้น ต้องตั้ง URL/key/model ครบและอนุมัติ data-use แยก |
| AI Image Studio | มี image generation/edit worker, authenticated media upload, media gateway, PNG validation และ artifact preview/download contract | ยังต้องทดสอบกับ provider credentials และไฟล์จริงบน deployed environment |
| CGN PetTransform | มี image-edit worker สำหรับ cat/dog/rabbit/bird/other และ style validation | เป็น image transformation เท่านั้น; Pet video ไม่เปิดเพราะยังไม่มี backend ที่รองรับ |
| CGNReel | มี vertical reel render path, MP4 output metadata และ media URL contract | ยังต้องรัน E2E ด้วย MP4 จริงบนเครื่องที่มี ffmpeg และตรวจคุณภาพ output |
| MultiPhone Manager | local ADB inventory, authenticated API, device details, read-only scrcpy mirror start/stop, concurrency limit และ host system metrics | ยังไม่รองรับ tap/swipe/install control; ยังต้องทดสอบกับ Android devices จริง |
| System Resource Monitor | local authenticated read-only metrics API: CPU sampling, RAM, disk, network-interface count และ process metrics; มี host-tool connection panel ใน Control Deck | ยังไม่มี continuous cloud ingestion, network throughput หรือ alert thresholds แบบครบวงจร |
| Media QC Checker | local FFprobe metadata QC, policy checks และ API/test suite | ยังไม่ใช่ visual AI QC, perceptual quality หรือ audio-content review |
| Control Deck UI v2 | Neon Cat branding, module catalog, workforce, MIRIN approvals, queue/ops telemetry, MultiPhone, System Monitor, cloud health และ host-tool connections | local host agents ต้องรันบนเครื่อง host และตั้ง endpoint/token; APK ไม่ได้ฝัง ADB/ffmpeg host service |
| PWA | manifest, install prompt, offline app-shell service worker และ cache เฉพาะ static shell; ไม่ cache API/token | ต้อง deploy ผ่าน HTTPS และทดสอบ install/offline บนอุปกรณ์จริง |
| BaeMoo AI | authenticated conversations, persistent message schema และ inference fail-closed เมื่อ worker disabled | ยังต้องเชื่อม provider/runtime จริงก่อนเปิด inference |
| Supabase security migration | PR #57 แก้รายชื่อตารางใน migration 0006 ที่ผิดจาก schema contract | ยังต้องตรวจ migration history บน hosted Supabase ก่อน apply/reconcile; ห้ามรัน migration ซ้ำโดยไม่ตรวจ |
| Docker/CI | build, typecheck, syntax, unit tests, Compose validation, Docker image build, container smoke tests และ BaeMoo persistence/fail-closed checks | latest integration head `2678822c`: Node.js CI และ full Docker CI ยัง in progress; ต้องรอ conclusion ก่อนถือว่าผ่าน |

## 2. Packaging artifacts ที่สร้างแล้ว (0.6.3)

ทั้งสอง artifact สร้างจาก integration commit เดียวกัน `e60e762f0669f3ea3aa16a17b0fcd27dc65fa487`:

| Package | ผล | ขนาด | ประเภท |
|---|---|---:|---|
| Android | Build และ upload ผ่าน | 4.23 MB | Debug APK |
| Windows x64 | Build และ upload ผ่าน | 92.6 MB | Installer artifact |

- [Android APK workflow](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/actions/runs/53234590799)
- [Windows installer workflow](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/actions/runs/53234590707)
- Artifacts มีอายุ 14 วันนับจากเวลาสร้าง
- ยังไม่ใช่ signed production release: Android keystore และ Windows code-signing certificate ยังไม่ได้ตรวจยืนยัน
- APK/EXE เป็น operator UI shell; Artifact Hub, AI Center, PostgreSQL, domain workers และ local host agents ต้องทำงานใน server/host environment ที่เหมาะสม ไม่ได้ถูกรวมเป็น service ทั้งหมดไว้ใน APK

## 3. งานที่ยังต้องทำก่อน Production Ready

### P0 — External providers, identity และ security

1. **Domain workers / provider E2E**
   - CGNMeta ต้องมี official affiliate/feed callback และ account permission จริง
   - CGNFlow ต้องมี generation/edit provider credentials และ callback จริง
   - CGNReel ต้องทดสอบ ffmpeg render จาก MP4 จริงและ validate output
   - Feline Universe ต้องทดสอบ character/media provider adapter
   - live snapshot ล่าสุด: domain workers 4 รายการยัง disabled และไม่มี heartbeat/webhook URL ที่ยืนยันแล้ว
   - CI container health ไม่ได้ยืนยันว่า external provider account ใช้งานได้

2. **n8n Cloud**
   - มี read-only health probe ไปยัง `https://cgnworkflow.app.n8n.cloud`
   - ยังไม่มีหลักฐาน workflow import → activate/publish → signed dispatch → callback E2E สำเร็จ
   - งาน n8n ถูกพักไว้ตามคำสั่งก่อนหน้า; ต้องได้รับอนุญาตก่อนเปิดใช้งาน workflow จริง
   - ห้ามส่ง API keys หรือ webhook secrets ในแชท

3. **Supabase Auth / account security**
   - Leaked Password Protection ยัง disabled จาก snapshot ก่อนหน้า; owner ต้องเปิดใน Auth Dashboard
   - ต้องตรวจ migration history ก่อน reconcile migration 0006 ที่แก้ใน PR
   - GitHub main branch protection/rules ยังไม่มีหลักฐานว่าตั้ง required checks ครบ
   - ต้องตรวจ provider scopes, secret rotation และ service-role boundary โดยไม่เปิดเผย secret

4. **AEGIS PRIME**
   - ต้อง deploy/configure independent evaluator และตั้ง `AEGIS_PRIME_SHARED_SECRET` ใน server secret store เท่านั้น
   - evaluator ต้อง sign release digest ที่ผูก commit, CI run และ evidence digest; ห้ามใช้ client-supplied PASS
   - จนกว่าจะมี signed attestation จริง ผล release gate ต้องเป็น UNVERIFIED

### P1 — Functional integration และ operational recovery

| Module | งานค้าง |
|---|---|
| AI Image Studio / PetTransform | provider E2E, storage retention, real-image validation, identity consistency และ quality review |
| CGNReel | ffmpeg real-file E2E, duration/codec validation, subtitle/audio checks และ platform publish adapter |
| MultiPhone | physical-device test, multiple session soak test, reconnect recovery และ authorized control workflows |
| System Resource Monitor | dashboard ingestion, watchdog, CPU/RAM/disk threshold rules, network throughput และ notification delivery |
| Media QC | visual/perceptual checks, audio/content rules, platform-specific thresholds และ dashboard ingestion |
| Publish Telemetry | verified platform callbacks, analytics ingestion, dedupe/retry และ metrics dashboard |
| Grooming Bridge | ตรวจ backend/workflow, booking integration และ customer data permissions |
| AI Workforce | import/activate specialist profiles ใน live Artifact Hub, provider mapping, tool permissions และ per-agent E2E |
| Tool Broker | เพิ่ม service ภายในแบบ allowlist-only: text.analyze, json.validate, sha256.digest, url.parse; bearer secret แบบ constant-time, per-user rate limit, bounded input, role-gated API, audit log และ container hardening; มี integration tests |
| General-purpose Isolated Code Sandbox | ยังไม่เปิด arbitrary code/shell execution; ต้องออกแบบ VM/container-per-job แยก network/egress, ephemeral workspace, quotas และ security review ก่อนพิจารณา |
| Notification Center | เพิ่ม persistent per-user inbox, unread/read state, read-all, 90-day expiry, account-scoped queries และ events จาก AI Workforce/MIRIN พร้อม Control Deck UI |
| Backup / Restore | scripts มีอยู่ แต่ยังไม่มี restore drill, RPO/RTO evidence, PostgreSQL+n8n consistency และ off-site verification |
| Cost / quota | provider usage ingestion, authoritative pricing map, quota enforcement และ cost alerts |
| Vector / knowledge runtime | ingestion, retrieval, tenant/role isolation, retention, provenance และ human review |
| License / device protection | server-side licensing, device binding, revocation และ abuse detection ยังไม่ครบ |

## 4. ข้อจำกัดด้าน icon, install และ capture protection

- Control Deck, Windows และ Android ใช้ CGNForce Neon Cat identity และ launcher artwork ชุดเดียวกัน
- Android ใช้ `FLAG_SECURE` เพื่อลด screenshot/recording ผ่าน Android standard APIs
- ไม่สามารถป้องกัน external camera, rooted device, modified OS หรือ file extraction ได้ 100%
- ห้ามอ้างว่า clone/copy prevention สมบูรณ์หรือป้องกัน capture ได้ทุกวิธี
- PWA install prompt ต้อง deploy บน HTTPS และตรวจ browser compatibility บนอุปกรณ์จริง

## 5. Automation และการทดสอบท้ายสุด

- Hourly GitHub workflows ทำ engineering audit/reminder และ CI; ไม่ได้ autonomous coding, merge หรือ deploy production เอง
- PowerShell/API integration tests ตามคำสั่งผู้ใช้ถูกเลื่อนไปทำเป็นขั้นตอนสุดท้าย หลัง internal systems, provider wiring และ packaging integration เสร็จ
- Windows backup/restore PowerShell syntax ถูกตรวจใน packaging workflow แล้ว แต่ยังไม่ได้ทำ restore drill หรือ run AI runtime API test script
- ไม่ถือว่า workflow health check เท่ากับ physical-device test หรือ external provider E2E

## 6. Final Release Gate

- [x] PR #57 รวม main history และกลับมา mergeable โดยไม่ force-push
- [ ] Node.js CI build/typecheck/test ผ่านสำหรับ latest integration head `2678822c` (in progress ณ 09:55 ICT)
- [x] Node.js CI build/typecheck/test ผ่านสำหรับ earlier integration head `0b07bfb`
- [x] Windows x64 installer artifact สร้างสำเร็จ
- [x] Android debug APK artifact สร้างสำเร็จ
- [x] MIRIN release gate ไม่รับ client-supplied AEGIS PASS และตรวจ HMAC attestation
- [ ] Full Docker CI รอบล่าสุดหลัง AEGIS, Tool Broker และ Notification Center changes ต้องจบ success
- [ ] Tool Broker allowlist integration tests และ Docker hardening ผ่าน CI\n- [ ] PR #57 reviewed และ merge โดยผู้มีสิทธิ์
- [ ] Hosted Supabase auth protection และ migration history ผ่าน owner review
- [ ] n8n signed dispatch/callback E2E ผ่าน เมื่อได้รับอนุญาตให้กลับมาทำ
- [ ] Provider E2E ของ CGNMeta, CGNFlow, CGNReel และ Feline Universe ผ่านด้วย test accounts
- [ ] AI Image Studio / PetTransform ผ่าน real-provider E2E
- [ ] MultiPhone ผ่าน physical Android device test
- [ ] Monitor และ Media QC ผ่าน host integration/soak tests
- [ ] Backup restore drill สำเร็จและมี evidence
- [ ] AEGIS PRIME independent evaluator attestation ผ่าน
- [ ] Android signed release และ Windows code signing verified
- [ ] PowerShell/API integration tests รันเป็นขั้นตอนสุดท้าย
- [ ] Stable GitHub Release พร้อม checksums, changelog และ rollback notes
- [ ] Main branch protection / required checks ถูกตั้งค่า

## 7. สรุป

ระบบหลักมี source code และมี automated build/test evidence หลายส่วนแล้ว รวมถึง APK/EXE debug/test artifacts เวอร์ชัน 0.6.3 แต่ยังไม่ควรประกาศ Production Ready จนกว่า external providers, n8n E2E, hosted Supabase security, AEGIS independent attestation, physical-device tests, backup restore drill และ signed release จะผ่านจริง

สถานะปัจจุบัน: **Integrated buildable candidate — not yet production-certified.**


## 8. Tool Broker implementation (integration PR #57)

- Private service `apps/tool-broker`, no published port, non-root container, read-only root filesystem, dropped Linux capabilities, no-new-privileges, 128 MiB memory, 0.5 CPU, 32 PID limit and no-exec tmpfs.
- API `POST /api/tools/execute` is authenticated by Artifact Hub, restricted to owner/admin/editor, bounded by Zod schema, timeout and audit logging. Internal broker bearer secret is server-only and compared in constant time.
- Four deterministic tools only: text analysis, JSON validation, SHA-256 digest and HTTP(S) URL parsing. No shell, arbitrary code, file system access or outbound network requests.
- Per-user 30 requests/minute, 64 KiB request body and 50,000-character tool input limits. Tests cover auth, allowlist, malformed JSON, unsafe URL schemes, credentials and body limits.
- This is a constrained utility broker, not a general-purpose code execution sandbox. The latter remains explicitly disabled until a separate VM/container-per-job threat model and security review are completed.


## 9. Notification Center implementation (integration PR #57)

- PostgreSQL table `user_notifications` references `users(id)` with `ON DELETE CASCADE`, category constraints, bounded title/message fields, metadata, `read_at`, and 90-day expiry.
- Authenticated APIs: `GET /api/notifications`, `POST /api/notifications/:id/read`, and `POST /api/notifications/read-all`. Every query is scoped to the authenticated user; expired notifications are excluded.
- AI Workforce queue submissions and MIRIN approval requests create persistent notifications. Notification-write failures are logged and do not roll back the primary business operation.
- Control Deck includes unread badge, refresh, per-item read and mark-all-read controls. User-supplied content is rendered with `textContent`.
- External email, push and SMS delivery adapters remain unconfigured; the inbox is an in-app persistent notification store.
