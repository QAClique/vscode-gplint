# Contributing

## Setup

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
- `npm run test:watch` — re-run tests on file changes
- `npm run package` — build the VSIX (`vsce package`)
- Use `F5` in VS Code to launch a new window with the Extension running in it. Verify it works correctly before submitting any changes.

See [AGENTS.md](AGENTS.md) for the testing philosophy (what we test and
what we deliberately do not test) and [docs/adr](docs/adr) for architecture
decisions.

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

1. Run `npm run lint` — must pass with zero errors
2. Run `npx prettier --check .` — must pass
3. Run `npm run tsc` — must pass
4. Run `npm test` — all tests must pass
5. Run `npm run build` — esbuild must bundle successfully
6. Run `npm run package` — VSIX packaging must succeed

## Publishing

The extension is published to two registries:

- **VS Code Marketplace** (VS Code) — publisher ID `qaclique`
- **Open VSX** (VSCodium, Cursor, Windsurf/Devin, Gitpod/Ona, Theia, etc.) —
  namespace `qaclique`

Both receive the same `.vsix`.

### One-time setup

1. Create the `qaclique` publisher at
   <https://marketplace.visualstudio.com/manage> and generate a
   Personal Access Token → repo secret `VSCE_PAT`.
2. Sign in to <https://open-vsx.org> with GitHub, create the `qaclique`
   namespace (`npx ovsx create-namespace qaclique -p <token>`) and
   generate a token → repo secret `OVSX_PAT`.
3. Optionally install the VSIX locally in a fork (VSCodium, Cursor, or
   Windsurf) to verify it appears.

### Publishing a release

1. Update `CHANGELOG.md` and the version in `package.json`.
2. Merge to `main` and tag the release (`vX.Y.Z`) so
   `release.yml` attaches the `.vsix` to a GitHub Release.
3. Run the **Publish to Marketplace** workflow (`workflow_dispatch`).
   It runs the full gate suite, packages once, and publishes the same
   VSIX to both registries.

For `1.0.0` and beyond, uncomment the `workflow_run` trigger in
`.github/workflows/publish.yml` to publish automatically after CI passes
on `main`.
