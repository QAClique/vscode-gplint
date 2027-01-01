# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.0.6] - 2027-01-01

### Security

- Updated bundled `minimatch` to 11.0.33 and `@isaacs/nonrecursive-glob-match`
  to 1.1.15 (via `vscode-languageclient`), fixing DFA cache eviction bypass
  (GHSA-69rp-mmxg-f33g / CVE-2026-162208) and superlinear compile-time CPU DoS
  (GHSA-p9q2-3w37-w9wr / CVE-2026-162207).

## [0.0.5] - 2026-12-25

### Security

- GPLint now stops resolving `gplint` and `.gplintrc` at the workspace folder
  boundary instead of walking up to the filesystem root, so modules and
  configuration outside the trusted workspace are not loaded. An explicit
  absolute `gplint.configFile` path is still honored.
- Declared the extension as unsupported in untrusted workspaces, keeping it
  disabled in VS Code Restricted Mode.
- Excluded `coverage/` reports and `.vsix` artifacts from packaged extensions.

### Fixed

- Replaced the retired Shields.io Visual Studio Marketplace README badge with
  a `vsmarketplacebadges.dev` badge that shows the published version.

### Changed

- Added source-mapped coverage reporting to Coveralls and a README coverage
  badge; `npm run test:coverage` now uses `c8` to produce text and `lcov`
  reports under `coverage/`.

## [0.0.4] - 2026-12-24

### Fixed

- Lowered the minimum compatible VS Code version to `^1.101.0` so VS Code
  forks that lag behind upstream (such as VSCodium and Cursor) can install the
  extension.
- Corrected the requirements documentation: the extension runs on VS Code's
  built-in Node.js runtime and does not need a separate Node.js installation.
  Node.js 22+ is only required for development.

### Changed

- Updated runtime dependencies: `vscode-languageclient` 12 and
  `vscode-languageserver` 11.
- The GPLint output channel is now a VS Code log channel, so its output can
  be filtered by log level.
- Updated dev tooling: `@cucumber/gherkin` 43, `@cucumber/messages` 35, and
  `@types/node` 26.

## [0.0.3] - 2026-12-23

### Fixed

- `no-trailing-spaces` diagnostics now span the entire trailing-whitespace
  run instead of only the last character.

### Changed

- Updated runtime dependencies: `vscode-languageserver-textdocument` 1.0.16
  and `vscode-uri` 3.2.0.
- Updated dev tooling: `@eslint/js` 9.39.5 and `@eslint/compat` 2.1.1.

## [0.0.2] - 2026-12-22

### Added

- Extension icon for Marketplace and editor listings.

## [0.0.1] - 2026-12-20

### Added

- Initial release.
- Lint `.feature` files as you type via the LSP diagnostic pull model.
- Inline diagnostics (red squiggly lines) for Gherkin lint errors.
- Configuration via `.gplintrc` or VS Code settings (`gplint.enable`,
  `gplint.configFile`, `gplint.rulesdir`).
- Custom rule directory support.
- `GPLint: Restart Server` and `GPLint: Revalidate All Files` commands.
- Published to the VS Code Marketplace.
