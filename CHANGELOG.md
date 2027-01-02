# Changelog

## 0.6.3 — 2027-01-02

- Preserve the CGNForce Neon Cat brand and installable Control Deck PWA manifest, install prompt and offline app-shell service worker.
- Extend AI Workforce priority scheduling with queue aging, backlog-age telemetry and operator visibility.
- Add explicitly approved primary-to-fallback AI provider routing for retryable provider failures.
- Improve authenticated MultiPhone host monitoring, media upload and generation/editing workflows.
- Harden integration CI, environment setup and deployment validation.

# CGNForce AI FinallyCore — Changelog

## [0.5.0] — 2027-01-01

### Added
- Introduced the neon black-cat orbit identity across the Command Deck, browser mark and wordmark.
- Added a reproducible icon-generation pipeline that produces the Windows and Android launcher PNG from a single design source.
- Refined the responsive Command Deck with a branded hero, clearer navigation, layered neon surfaces, accessible focus states and reduced-motion support.

### Fixed
- Switched app stylesheet and script references to relative paths so packaged Android WebView and desktop local-server paths resolve consistently.
- Updated the installed app version shown by the Version & Update Center.


All notable user-facing changes are recorded here. Releases are published with matching Windows EXE and Android APK installers when both builds are available.

## [0.4.0] — 2027-01-01

### Security
- Enabled Android FLAG_SECURE to block standard screenshots, screen recording and task-switcher previews.
- Enabled Electron Windows content protection to request exclusion from supported screen-capture paths.
- Added CI/build-time verification that Android MainActivity contains FLAG_SECURE.
- Documented security boundaries and the remaining server-side licensing/device-attestation requirements.

### Changed
- Added an in-app App Protection section under Settings & Connections.
- Bumped the Windows desktop and workspace version to 0.4.0.

## [0.3.0] — 2027-01-01

### Added
- Added an in-app Version & Update Center under Settings & Connections.
- Added installed-version and latest-release display.
- Added GitHub Releases lookup, platform-aware Windows EXE / Android APK download links, and the latest ten release notes.
- Added a tagged-release pipeline that builds both platform installers and attaches them to a GitHub Release.
- Added a consistent product version across the root workspace and Windows desktop package.

### Fixed
- Fixed setup checklist initialization to bind all six connection checkboxes instead of only the first one.
- Kept update installation user-confirmed by the operating system; the app does not silently replace installed binaries.

### Security
- Update metadata is read from the public GitHub Releases API.
- API credentials and provider secrets are not included in update requests or client-side storage.
- Update links are accepted only when they use HTTP or HTTPS.
