# CGNForce AI FinallyCore

Modular AI platform combining the CGN AI Center, Artifact Hub, 19 specialist workforce profiles, Command Deck, BaeMoo AI and workflow automation.

## Quick start — Windows

Requirements: Windows 10/11 x64, Git, Docker Desktop with Linux containers/WSL2, Node.js 20+ for packaging.

```powershell
git clone https://github.com/MasterofCGN/CGNForce-AI-FinallyCore.git
Set-Location CGNForce-AI-FinallyCore
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\install-windows.ps1
```

The installer creates local random secrets and starts PostgreSQL, Artifact Hub, CGN AI Center and n8n. Configure your own Supabase values in the private .env file, then recreate AI Center:

```powershell
docker compose up -d --force-recreate cgn-ai-center
docker compose ps
```

## Build installable applications

```powershell
.\scripts\build-desktop.ps1
.\scripts\build-mobile.ps1
```

- Windows installer: dist/desktop/CGNForce-AI-FinallyCore-Setup-0.3.0-x64.exe
- Android debug APK: dist/mobile/CGNForce-AI-FinallyCore-debug.apk

See [Build and packaging guide](docs/BUILD_PACKAGING_TH.md). GitHub Actions also builds both packages and publishes them as downloadable workflow artifacts.

## Local endpoints

- Artifact Hub: http://localhost:3001
- CGN AI Center: http://localhost:3000 (or CGN_AI_CENTER_PORT)
- n8n: http://localhost:5678

Read [Thai local deployment guide](docs/LOCAL_RUN_TH.md), [AI Workforce architecture](docs/AI_WORKFORCE_TH.md), [free-tier AI runtime](docs/AI_RUNTIME_FREE_TIER_TH.md), [project skill integration](docs/PROJECT_SKILLS_INTEGRATION_TH.md), and [upload guide](docs/UPLOAD_GUIDE_TH.md).

## Domain workers

Operational guide: [`docs/DOMAIN_WORKERS_TH.md`](docs/DOMAIN_WORKERS_TH.md). CGNMeta, CGNFlow, CGNReel and Feline Universe run as authenticated, persistent Docker worker services with FFmpeg media processing and signed AI Center callbacks.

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

```bash
npm ci
npm run build
npm run typecheck
npm test
docker compose config --quiet
```

The CI pipeline additionally builds both API images and runs PostgreSQL, health and authorization smoke tests. See GitHub Actions for current evidence.

## Security and capability boundary

Never commit .env, Supabase service-role keys, JWT secrets, OAuth tokens or provider credentials. Use HTTPS, restricted CORS and a secret manager for hosted APIs. Desktop EXE and Android APK package the operator UI; they do not bundle or deploy backend infrastructure. Worker adapters are not video-generation or social-publishing providers. n8n workflows must be imported/configured/activated by an authorized operator.

## Central first-run setup

Configure the central server once for Android APK, Windows EXE and Web clients. See [Central Setup Guide (Thai)](docs/CENTRAL_SETUP_TH.md) and run `scripts/setup-cgn.ps1` from the repository root on the server.


## Brand assets
- `apps/control-panel/public/cgnforce-mark.svg` — app mark and favicon.
- `apps/control-panel/public/cgnforce-wordmark.svg` — horizontal product wordmark.
- `desktop-app/assets/cgnforce-icon-256.png` — 256×256 master icon used by Electron Builder and Android launcher generation.

## Version history and in-app updates

Current app version: **0.3.0**. Open **Settings & Connections → Version & Update Center** to check GitHub Releases, view the latest ten release notes, and download the Windows EXE or Android APK for the current device. See [Thai update and signing guide](docs/VERSION_UPDATE_CENTER_TH.md) and [Changelog](CHANGELOG.md).
