# CGNForce-AI-FinallyCore — งานค้างจากคำสั่งเดิมและ Release Readiness Audit

วันที่ตรวจ: 2027-01-02  
ฐานตรวจ: `main` commit `c14ca73cbb4d2f286d7de677cbeab1e732249c31` และ PR ที่เปิดอยู่ในวันที่ตรวจ

เอกสารนี้แยก **มี source code**, **ผ่าน CI**, **เชื่อมต่อบริการจริง**, และ **พร้อมใช้งานจริง** ออกจากกัน ไม่ถือว่ามีไฟล์หรือมี UI เท่ากับระบบทำงานครบแล้ว

## 1. สิ่งที่มีหลักฐานว่าทำแล้ว

| งานเดิม | หลักฐาน | สถานะ |
|---|---|---|
| MIRIN Full System Blueprint v2.0 | PR #31 merged | รวมเอกสารสถาปัตยกรรมและ governance |
| MIRIN runtime / approvals | PR #32 และ #33 merged | มี runtime API, digest-bound approval queue และ review UI |
| GitHub Shipping Expert AI | PR #42 merged | skill และ registry ถูกเพิ่มใน repository |
| Creative Studios UI และ CGNForce branding | PR #36 merged | มี Creative Studios, cat-orbit mark, wordmark และ desktop icon |
| BaeMoo AI / Artifact Hub / AI Center | main source + CI | API, authentication, persistence และ fail-closed inference ผ่าน CI |
| Supabase worker idempotency/security | migrations 0002–0006 | hosted migrations ถูก apply และ RPC claim/complete ถูกตรวจแล้ว |
| Android screenshot/recording flag | Android build workflow/script | มีการใส่ `FLAG_SECURE` ใน native Android MainActivity |
| Windows / Android packaging pipeline | build scripts + GitHub Actions | สร้าง Windows installer และ debug APK ได้ใน Actions; ยังไม่เท่ากับ stable signed release |
| Hourly audit/reminder | `.github/workflows/cgn-hourly-engineering-audit.yml`, `cgn-hourly-reminder.yml` | ส่งรายงาน/เตือนตามกำหนด ไม่ได้แก้โค้ดหรือ deploy เอง |
| MultiPhone foundation | PR #50, CI validate/build ผ่าน | local ADB inventory/read-only device info; ยังไม่ใช่ remote device-control suite |
| System Resource Monitor | PR #51, CI ผ่าน | local authenticated host metrics agent; ยังไม่ส่ง metrics เข้า Dashboard |
| Media QC Checker | PR #52, CI ผ่าน | local FFprobe metadata QC; ไม่ใช่ visual AI quality review |
| PWA install experience | PR #53 | เพิ่ม manifest, install prompt, service worker, brand icon และ version 0.6.3; CI ยังอยู่ระหว่างตรวจ ณ เวลาจัดทำ |

## 2. งานที่ยังไม่เสร็จหรือยังไม่มีหลักฐาน E2E

### P0 — ปิดก่อนประกาศ Production Ready

1. **Provider / domain execution**
   - CGNMeta worker ยังต้องมี official affiliate/feed callback และ account permission ที่ใช้งานได้จริง
   - CGNReel และ CGNFlow ยังต้องมี media generation/render/publish adapters และ credentials
   - Feline Universe ยังต้องมี consistent character/media provider adapter
   - CI container health ไม่ได้ยืนยันว่าบัญชีภายนอกหรือ provider ทำงานได้
   - สถานะ live database ที่ตรวจล่าสุด: domain AI workers ทั้ง 4 รายการยัง disabled; ห้ามเปิดก่อนทดสอบ endpoint, credentials, callback signature และ data approval

2. **n8n Cloud E2E**
   - มี workflow JSON templates แต่ยังไม่มีหลักฐานว่าถูก import, activate/publish และทำ signed dispatch → callback บน Cloud URL สำเร็จ
   - ผู้ใช้เคยสั่งพักงาน n8n เพื่อไปทำส่วนอื่น จึงยังคงเป็น backlog ที่พักไว้ ไม่ใช่งานที่อ้างว่าจบแล้ว
   - ไม่เก็บหรือขอ API key ในแชท

3. **Security / account governance**
   - Supabase Leaked Password Protection ยัง disabled; ต้องเปิดจาก Auth Dashboard โดย owner
   - GitHub main branch protection/rules ยังไม่ยืนยันและเคยรายงานว่า `protected: false`
   - ต้องตรวจ secret และ permission สำหรับ production provider โดยไม่เปิดเผยค่า secret
   - Android release signing secrets ยังไม่ verified: `CGN_ANDROID_KEYSTORE_BASE64`, `CGN_ANDROID_KEYSTORE_PASSWORD`, `CGN_ANDROID_KEY_ALIAS`, `CGN_ANDROID_KEY_PASSWORD`

4. **Release**
   - ยังไม่มี stable GitHub Release ที่ยืนยันแล้ว
   - APK ที่มีในอดีตเป็น debug artifact; ห้ามใช้แทน signed production release
   - ต้อง build final .exe/.apk หลังรวม PR ที่ผ่าน gate ทั้งหมด และทดสอบติดตั้งบนอุปกรณ์จริง

### P1 — ฟังก์ชันที่มี UI/ฐานงาน แต่ยังไม่ครบ

| Module / คำสั่งเดิม | สภาพปัจจุบัน | งานที่ยังต้องทำ |
|---|---|---|
| AI Image Studio | มี module catalog/UI | backend execution, provider integration, storage, job status และ output validation |
| CGN PetTransform | มี module catalog/UI | image transformation backend, pet identity/consistency, provider + artifact workflow |
| MultiPhone Manager | PR #50 | scrcpy/screen wall, authorized tap/swipe/install workflows, multi-device session management และ physical-device E2E |
| System Resource Monitor | PR #51 | secure dashboard ingestion, CPU utilization sampling, network throughput, alert thresholds และ watchdog |
| Media QC Checker | PR #52 | perceptual/visual QC, audio/content checks, platform-specific rules และ dashboard integration |
| Publish Telemetry | module catalog | verified platform callbacks, analytics ingestion, retry/deduplication, metrics dashboard |
| Grooming Bridge | module catalog | ตรวจสอบ workflow/backend และต่อระบบ booking/customer data จริง |
| AI Workforce specialist roles | role/skill definitions + registry | import ลง Artifact Hub owner/admin runtime, provider mapping, real tool permissions และ per-agent E2E |
| Backup / Restore | scripts มีอยู่ | restore drill, recovery-time evidence, PostgreSQL/n8n consistency และ off-site backup verification |
| Monitoring / Alerting | API/job/worker telemetry บางส่วน | watchdog, stale worker alert, queue retry/DLQ operator controls และ notification delivery |
| Cost / quota | ยังไม่มี authoritative pricing contract ครบ | provider usage ingestion, quota alerts และ cost accounting ที่อ้างอิงราคา provider จริง |
| Vector / knowledge runtime | เป็น roadmap | ingestion, retrieval, tenant/role isolation, retention และ human review |

## 3. Icon, UI และการติดตั้ง

- UI และ brand artwork ที่เคยออกแบบอยู่ใน main จาก PR #36 แล้ว ไม่ได้หายไป
- Desktop installer ใช้ `desktop-app/assets/cgnforce-icon-256.png`; Android pipeline สร้าง launcher density assets จาก artwork เดียวกัน
- สิ่งที่ยังขาดคือ browser/PWA install path และ icon/manifest ที่ browser ใช้ได้ครบ — เพิ่มใน PR #53
- PR #53 ตั้ง app version เป็น **0.6.3** และเพิ่ม install button, web manifest, service worker และ raster icon ใน Control Deck
- PWA ต้องถูก deploy บน HTTPS ก่อน Chrome Android จึงจะแสดง native install prompt ได้ การ merge PR อย่างเดียวไม่ได้ติดตั้งแอปลงเครื่องผู้ใช้โดยอัตโนมัติ
- Windows/Android native package ยังต้อง build ใหม่จาก source หลัง merge และ Android stable release ต้องมี signing secrets ที่ตรวจแล้ว

## 4. การป้องกันการคัดลอก / แคปหน้าจอ

- Android `FLAG_SECURE` ลดการจับภาพหน้าจอ/recording ผ่านกลไกมาตรฐานของ Android ในหน้าต่างแอป
- ไม่สามารถรับประกันการป้องกันการถ่ายภาพด้วยกล้องภายนอก, rooted device, modified OS หรือการดึงไฟล์จากเครื่องได้
- ยังไม่มีหลักฐานระบบ licensing/activation แบบ server-side, device binding, revocation และ abuse detection ที่ครบวงจร
- จึงยังห้ามโฆษณาว่า “ป้องกันการ clone/copy ได้ 100%” หรือ “กัน capture ได้ทุกวิธี”

## 5. Automation ที่เคยสั่งให้ทำทุกชั่วโมง

- Hourly GitHub workflows มีอยู่และใช้ส่ง audit/reminder
- workflow เหล่านี้ตรวจ build/typecheck/test/compose และแจ้งผลเท่านั้น ไม่ได้ autonomous coding, merge, deploy หรือแก้ production
- ต้องแยก “ตรวจอัตโนมัติทุกชั่วโมง” ออกจาก “พัฒนาและ deploy อัตโนมัติทุกชั่วโมง” ซึ่งยังไม่เปิดใช้งาน

## 6. Release gate ที่ต้องมีหลักฐาน

- [ ] PR #48/#49/#50/#51/#52/#53 reviewed และ merge ตาม dependency order หลัง CI ผ่าน
- [ ] Hosted Supabase auth protection และ security settings ผ่าน owner review
- [ ] n8n signed dispatch/callback E2E ผ่าน (เมื่อผู้ใช้อนุมัติให้กลับมาทำ)
- [ ] Provider E2E ของ CGNMeta, CGNFlow, CGNReel, Feline Universe ผ่านด้วย test accounts
- [ ] AI Image Studio และ PetTransform backend ผ่าน E2E
- [ ] MultiPhone ผ่าน physical Android device test
- [ ] Monitor/Media QC เชื่อม dashboard และผ่าน host smoke test
- [ ] Backup restore drill สำเร็จและมี evidence
- [ ] Android signed release secrets ตรวจแล้วและ signed APK ติดตั้งได้
- [ ] Windows installer และ Android package build จาก commit เดียวกัน
- [ ] Stable GitHub Release พร้อม checksums, changelog และ rollback notes
- [ ] Main branch protection / required checks ถูกตั้งค่า

## 7. สรุป

ระบบหลักและ UI หลายส่วนมี source code และ CI evidence แล้ว แต่ยังมีช่องว่างระหว่าง source, connected provider, production activation และ physical-device validation หลายจุด รายงานนี้เป็นรายการงานค้างที่ใช้ติดตาม ไม่ใช่คำประกาศว่าโปรแกรมทั้งหมดพร้อม Production แล้ว
