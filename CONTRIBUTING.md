# Contributing

## Setup

Development requires Node.js 22+ and npm (CI uses Node.js 24). Users do not
need a separate Node.js installation; the extension runs on VS Code's built-in
Node.js runtime.

```bash
git clone https://github.com/QAclique/vscode-gplint.git
cd vscode-gplint
npm install
```

## Development

- `npm run build` — bundle client and server with esbuild
- `npm run lint` — run ESLint (Airbnb TypeScript style)
- `npm run lint:fix` — ESLint autofix + Prettier
- `npm run format` — format with Prettier
- `npm run tsc` — type-check with TypeScript
- `npm test` — compile test tsconfig and run unit tests
- `npm run test:coverage` — run tests with source-mapped coverage (writes `coverage/lcov.info`)
- `npm run test:watch` — re-run tests on file changes
- `npm run package` — build the VSIX (`vsce package`)
- Use `F5` in VS Code to launch a new window with the Extension running in it. Verify it works correctly before submitting any changes.

See [AGENTS.md](AGENTS.md) for the testing philosophy (what we test and
what we deliberately do not test) and [docs/adr](docs/adr) for architecture
decisions.

## Branching

- Do not commit directly to `main`; work on a feature branch and open a pull request.
- Suggested branch naming for feature branches:
  `<prefix>/ISSUE-<ticket-number>-<short-description>`, with a purpose prefix such as `feature/`,
  `bugfix/`, `hotfix/`, `doc/`, or `refactor/` (e.g.,
  `feature/ISSUE-40-add-gherkin-cucumber-support`). This follows option 3 ("Incorporate Ticket Numbers
  or Identifiers") of https://dev.to/jps27cse/github-branching-name-best-practices-49ei. It is a
  suggestion, not enforced automatically.

## Project structure

```text
client/src/          VS Code extension client (activation, commands)
server/src/          LSP server implementation
  diagnostics.ts     Pure helpers: getRuleLevel, parseErrorsToDiagnostics, ruleErrorsToDiagnostics
  gherkin.ts         Gherkin parsing with dependency injection
  server.ts          LSP server bootstrap (connection, document sync)
  tests/             Unit tests (node --test)
    diagnostics.test.ts    Tier 1: pure function tests
    lint-fixtures.test.ts  Tier 2: contract tests for gplint → LSP mapping
    fixtures/              .feature files for Tier 2 tests
shared/              Shared types between client and server
docs/adr/            Architecture decision records
AGENTS.md            Directives for AI agents working on this repo
CHANGELOG.md         Release notes (Keep a Changelog)
```

## Before submitting a PR

1. Run `npm run format` — Prettier formatting first
2. Run `npm run lint` — must pass with zero errors
3. Run `npx prettier --check .` — must pass
4. Run `npm run tsc` — must pass
5. Run `npm test` — all tests must pass
6. Run `npm run build` — esbuild must bundle successfully
7. Run `npm run package` — VSIX packaging must succeed
8. Add a bullet under `## [Unreleased]` in `CHANGELOG.md` when the change is
   user-visible (not needed for internal-only or dependency-bump PRs)

## Publishing

The extension is published to two registries:

- **VS Code Marketplace** (VS Code) — publisher ID `qaclique`
- **Open VSX** (VSCodium, Cursor, Windsurf/Devin, Gitpod/Ona, Theia, etc.) —
  namespace `qaclique`

Both receive the same `.vsix`. Both registries use GitHub Actions OIDC
trusted publishing, so no long-lived publishing tokens are stored in
repository secrets. Open VSX requires a trusted publisher registration for
`qaclique.vscode-gplint` pointing at `QAClique/vscode-gplint`, workflow
`publish.yml`.

Releases are cut deliberately, not on every merge. Merging to `main` —
including Dependabot PRs — does not publish. Minor/patch Dependabot updates
are grouped per ecosystem and majors stay individual; merge them as they pass
CI and include them in the next release.

### Cutting a release

1. Move the `[Unreleased]` entries in `CHANGELOG.md` into a new dated
   `## [X.Y.Z] - YYYY-MM-DD` section.
2. Bump the version in `package.json` and `package-lock.json`
   (`npm version X.Y.Z --no-git-tag-version`) in a release PR, then merge it
   to `main`.
3. Tag and push `vX.Y.Z` so `release.yml` runs the gates and attaches the
   `.vsix` to a GitHub Release.
4. Publish:
   - **Current bootstrap:** run the **Publish to Marketplace** workflow
     (`workflow_dispatch`) with the target `registry` (`both`, `marketplace`,
     or `openvsx`). It runs the full gate suite, packages once, and publishes
     the same VSIX.
   - **From `1.0.0`:** switch `publish.yml` to trigger on `v*` tags or GitHub
     Releases (for example `on.push.tags: ["v*"]`) so tagging publishes
     automatically. Do not add a `workflow_run` trigger on CI/`main`: it would
     publish every merge, including Dependabot PRs.
