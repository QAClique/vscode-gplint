# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- `no-trailing-spaces` diagnostics now span the entire trailing-whitespace
  run instead of only the last character.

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
