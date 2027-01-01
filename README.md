# CGNForce AI FinallyCore

**Modular AI Platform · Command Deck · BaeMoo AI · 19 AI Workforce Profiles**

คู่มือนี้ครอบคลุมการติดตั้ง Windows EXE, Android APK, การเชื่อมต่อ API กลาง และการอัปเดตโปรแกรมจากภายในแอป

## เลือกวิธีติดตั้ง

| อุปกรณ์ | ไฟล์ | วิธีติดตั้ง |
|---|---|---|
| Windows 10/11 x64 | CGNForce-AI-FinallyCore-Setup-0.6.2-x64.exe | ดาวน์โหลดแล้วเปิด Installer |
| Android 12+ | CGNForce-AI-FinallyCore-debug.apk | ดาวน์โหลด APK แล้วติดตั้งผ่าน Android Package Installer |
| Web | Control Deck deployment | เปิด URL ของระบบที่ deploy ไว้ |

> เวอร์ชันชุดปรับปรุงนี้: **0.6.2** — Creative Studios, Studio Job Dispatch, payload templates และ Neon Cat identity ไฟล์ติดตั้งเวอร์ชันนี้จะพร้อมดาวน์โหลดหลัง GitHub Actions ผ่านและ PR merge เข้า main แล้ว

## ติดตั้งบน Android (รวม Infinix XOS / Android 12)

1. เปิดหน้า [Build Android APK – GitHub Actions](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/actions/workflows/build-mobile.yml)
2. เลือก workflow run ล่าสุดที่สถานะ **Success** และอยู่บน branch main
3. เลื่อนลงไปที่ **Artifacts** แล้วดาวน์โหลด CGNForce-AI-FinallyCore-Android-APK
4. แตกไฟล์ ZIP ที่ดาวน์โหลด จะได้ไฟล์ APK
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
2. เลือก workflow run ล่าสุดที่สถานะ **Success** บน branch main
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

- Windows installer: dist/desktop/CGNForce-AI-FinallyCore-Setup-0.6.2-x64.exe
- Android debug APK: dist/mobile/CGNForce-AI-FinallyCore-debug.apk

ดู [Build and packaging guide](docs/BUILD_PACKAGING_TH.md). GitHub Actions builds both packages and publishes downloadable workflow artifacts (retention 14 days).

---
## Local endpoints

- Artifact Hub: http://localhost:3001
- CGN AI Center: http://localhost:3000 (or CGN_AI_CENTER_PORT)
- n8n: http://localhost:5678

Read [Thai local deployment guide](docs/LOCAL_RUN_TH.md), [AI Workforce architecture](docs/AI_WORKFORCE_TH.md), [free-tier AI runtime](docs/AI_RUNTIME_FREE_TIER_TH.md), [project skill integration](docs/PROJECT_SKILLS_INTEGRATION_TH.md), and [upload guide](docs/UPLOAD_GUIDE_TH.md).

## Domain workers

Operational guide: [docs/DOMAIN_WORKERS_TH.md](docs/DOMAIN_WORKERS_TH.md). CGNMeta, CGNFlow, CGNReel and Feline Universe run as authenticated, persistent Docker worker services with FFmpeg media processing and signed AI Center callbacks.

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

Current app version: **0.6.2**. Open **Settings & Connections → Version & Update Center** to check GitHub Releases, view release notes, and download the Windows EXE or Android APK for the current device. See [Thai update and signing guide](docs/VERSION_UPDATE_CENTER_TH.md) and [Changelog](CHANGELOG.md).

## Release 0.6.0 — Creative Studios UI

- Added a dedicated Creative Studios workspace for CGNMeta, CGNFlow, CGNReel, and Feline Universe.
- Added responsive studio selection cards, workspace capability summaries, and runtime-status disclosure.
- Refreshed the CGNForce application mark and aligned the Control Deck navigation with the new studio experience.
- This release updates the frontend workspace and branding; it does not claim that external AI providers, worker runtimes, or publishers are connected until their live health checks pass.


## Release 0.6.1 — Studio Job Dispatch

- Added Studio-specific task selection for CGNMeta, CGNFlow, CGNReel and Feline Universe.
- Studio actions now open the existing authenticated Job Queue flow with the corresponding documented worker operation and a structured payload.
- The operator must select a registered project and enter an entity identifier before dispatch.
- Dispatch still depends on the API, worker, provider and any required partner/publisher credentials being configured; this UI does not claim those external services are connected.


## Release 0.6.2 — Studio Payload Templates

- Studio dispatch now preloads an operation-specific JSON payload template based on the documented worker contract.
- Added safer project selection and a reminder to replace template values before dispatch.
- Idempotency keys now include the job type so distinct operations for the same entity and slot do not collide.
- CGNReel remains an approval-gated workflow; a template does not grant publish approval or enable a publisher integration.
