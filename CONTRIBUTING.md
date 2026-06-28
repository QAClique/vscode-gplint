# Contributing

## Setup

```bash
git clone https://github.com/QAClique/vscode-gplint.git
cd vscode-gplint
npm install
```

## Development

- `npm run build` — bundle client and server with esbuild
- `npm run lint` — run ESLint (Airbnb TypeScript style)
- `npm run tsc` — type-check with TypeScript
- `npm test` — compile test tsconfig and run unit tests
- `npm run test:watch` — re-run tests on file changes
- Use `F5` in VS Code to launch a new window with the Extension running in it. Verify it works correctly before submitting any changes.

## Project structure

```text
client/src/          VS Code extension client (activation, commands)
server/src/          LSP server implementation
  diagnostics.ts     Pure helpers: getRuleLevel, parseErrorsToDiagnostics, ruleErrorsToDiagnostics
  gherkin.ts         Gherkin parsing with dependency injection
  server.ts          LSP server bootstrap (connection, document sync)
  tests/             Unit tests (node --test)
    diagnostics.test.ts    Tier 1: pure function tests
    lint-fixtures.test.ts  Tier 2: fixture-based integration tests
    fixtures/              .feature files for Tier 2 tests
shared/              Shared types between client and server
```

## Before submitting a PR

1. Run `npm run lint` — must pass with zero errors
2. Run `npm run tsc` — must pass
3. Run `npm test` — all tests must pass
4. Run `npm run build` — esbuild must bundle successfully
