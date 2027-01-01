# CGNForce AI FinallyCore — Changelog

All notable user-facing changes are recorded here. Releases are published with matching Windows EXE and Android APK installers when both builds are available.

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
