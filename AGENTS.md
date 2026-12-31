# Agent directives for vscode-gplint

This file directs AI agents (and humans) working on the GPLint VS Code extension.
Read it before writing code. The rules here are non-negotiable unless you update
this file first.

## What this plugin does

It is a VS Code language-client extension that runs the [gplint](https://github.com/gplint/gplint)
Gherkin linter on every change to `.feature` files and
shows linting errors as red squiggly lines via the LSP diagnostic pull model.

Architecture (see `docs/adr/0001-architecture.md`):

```
VS Code (extension host, client/src/extension.ts)
  → LanguageClient (vscode-languageclient)
    → LSP adapter (server/src/server.ts)
      → lintFeature module (server/src/lint-feature.ts)
        → gplint + @cucumber/gherkin + @cucumber/messages
          resolved from the USER's workspace at runtime (not bundled)
```

## What we own vs. what we don't own

**We own:** the VS Code extension client, the LSP server, diagnostics mapping,
config loading, and the glue between them.

**We do NOT own:** VS Code itself (it's the host), gplint (external npm package),
@cucumber/gherkin / @cucumber/messages (external npm packages resolved from the
user's workspace).

**Consequence:** We do **not** write unit tests for VS Code or for gplint.
Tests live in `server/src/tests/` and cover only the plugin's own code:
pure functions (`diagnostics.ts`, `config.ts`), pipeline integration through `lintFeature()`,
and contract tests at the gplint boundary (position mapping, source/code tagging).

## Test pyramid

1. **Unit tests** (base, many): pure functions in `server/src/diagnostics.ts`
   and `getRuleLevel()` in `server/src/config.ts`.
   Run with `node --test`. Fast, cheap, no mocks.
2. **Pipeline tests** (middle): `server/src/tests/lint-feature.test.ts` drives
   `lintFeature()` through resolution → config → parse → rule-runner →
   diagnostics against repo fixtures. No LSP connection required.
3. **Contract tests** (middle, few): at the gplint boundary. Verify that our
   `ruleErrorsToDiagnostics()` correctly maps gplint's reported line numbers
   to 0-based LSP positions, and that `source`/`code`/`severity` are set right.
   Do NOT hardcode gplint's internal line numbers.
4. **E2E tests** (minimal): none currently. Manual F5 verification in VS Code
   is the E2E gate.

## Coding standard

- **ESLint 9** flat config (`eslint.config.mjs`).
- Style base: `eslint-config-airbnb-extended` (Airbnb-inspired, ESLint 9 compatible).
- **Write compliant code on the first pass.** Use double quotes, 2-space indent,
  trailing commas, and the Airbnb/ESLint 9 style so `npm run lint` passes
  without fixes. Do not rely on `lint:fix` to clean up after you; that is for
  exceptional cases only.
- **Run Prettier before ESLint and tests.** Format first (`npm run format`),
  then lint and type-check against the formatted code. Prettier changes layout,
  not logic — settle formatting before verifying behavior.
- Formatting: **Prettier** owns formatting; ESLint owns logic. Run
  `npm run format` to fix, `npm run lint:fix` to autofix lint + format.
- TypeScript: strict mode, `tsc --noEmit` must pass.
- Line length: 120 chars, 2-space indent.

### JSDoc comments

Every function and method must have a JSDoc comment in this form:

```ts
/**
 * Gets name of alert on specified row
 *
 * @param row of the alert to open
 * @returns name of alert
 */
```

- Write a short plain-English description of what the function does; the
  comment is where a specific or vague name is made precise.
- Include one `@param <name> <description>` line for every parameter.
- Include `@returns <description>` for every function that returns a value.
- Applies to exported and internal functions, interface callbacks, and test
  helper functions.

### ESLint 9 lint gotchas (avoid waste cycles)

`eslint-config-airbnb-extended` (ESLint 9) is strict. These are the patterns
that repeatedly fail and how to write them correctly the first time:

- **Import ordering (`import-x/order`)**: named imports within a group must be
  alphabetically sorted, groups need blank lines between them, and there must
  be no blank line _within_ a group. Relative imports (`./config`, `./diagnostics`)
  sort before type imports (`import type { ... }`). Use `npm run lint:fix` to
  auto-reorder, but prefer writing it right.
- **Interface method signatures**: shorthand `foo(): void` is forbidden in
  interfaces. Use function-property syntax: `foo: (message: string) => void;`.
- **`glob` returns an async iterator, not a Promise**: `await glob(...)` fails
  `@typescript-eslint/await-thenable`. Use `for await (const entry of glob(...))`
  with an `// eslint-disable-next-line no-restricted-syntax` comment on the
  `for await` line, or collect results inside an async mapper.
- **`no-restricted-syntax`**: `for...of` / `for await...of` loops are
  discouraged. Prefer `.map()` / `.forEach()` / `Promise.all()`. If you must
  iterate an async iterator, add the disable comment above the loop.
- **`no-continue`**: `continue` statements are forbidden. Restructure with
  early `return` inside `.forEach()` callbacks instead.
- **`any` at module boundaries**: `@typescript-eslint/explicit-module-boundary-types`
  flags `any` parameters/returns on exported functions. Either type them
  (`Record<string, unknown>`) or add an `// eslint-disable-next-line` comment
  above the function/parameter.
- **`prefer-optional-chain`**: use `paths?.gherkin` instead of `!paths || !paths.gherkin`.
- **`prefer-nullish-coalescing`**: use `additionalRulesDirs ?? []` instead of
  `additionalRulesDirs || []`.
- **`no-console`**: `console.warn`/`console.log` are flagged. Add
  `// eslint-disable-next-line no-console` above the statement, or route logging
  through an injected `Logger` callback (as `rule-runner.ts` does).

## npm scripts

| Script                  | Purpose                                     |
| ----------------------- | ------------------------------------------- |
| `npm run build`         | esbuild bundle client + server              |
| `npm run lint`          | ESLint (must pass, zero errors)             |
| `npm run lint:fix`      | ESLint --fix + Prettier --write             |
| `npm run format`        | Prettier --write                            |
| `npm run tsc`           | TypeScript type-check (must pass)           |
| `npm test`              | Compile test TS + run `node --test`         |
| `npm run test:ci`       | JUnit reporter for CI                       |
| `npm run test:coverage` | Source-mapped coverage via c8 (text + lcov) |
| `npm run package`       | `vsce package` (produces .vsix)             |

## Before every PR

1. `npm run format` — Prettier formatting first
2. `npm run lint` — zero errors
3. `npm run tsc` — passes
4. `npm test` — all tests pass
5. `npm run build` — esbuild bundles successfully
6. `npm run format` — if Prettier changed anything, commit those changes too
7. Update `CHANGELOG.md` under `[Unreleased]` if the PR changes
   user-visible behavior

## Changelog and releases

- **User-visible changes require a changelog entry in the same PR.** Add a
  bullet under `## [Unreleased]` in `CHANGELOG.md` for new behavior, fixes,
  settings, commands, and packaging/listing changes. Internal-only changes
  (refactors, tests, docs, tooling, formatting) do not need one; dependency
  bumps only need an entry if they change user-visible behavior.
- **Do not bump the version in feature, fix, or dependency PRs.** Version bumps
  happen only in a deliberate release PR that moves `[Unreleased]` entries into
  a dated `## [X.Y.Z] - YYYY-MM-DD` section and updates `package.json` and
  `package-lock.json`.
- **Releases are cut from tags, not merges.** Merging to `main` (including
  Dependabot PRs) must not publish to the VS Code Marketplace or Open VSX.
  Publishing is triggered by a `vX.Y.Z` tag / GitHub Release (or manual
  `workflow_dispatch` during bootstrap), never by `workflow_run` on every CI
  run on `main`.

## Dev workflow

- `F5` in VS Code launches a new Extension Development Host with the plugin
  loaded. Verify `.feature` files get red squiggly lines before submitting.
- The server resolves `gplint` from the user's workspace (`npm install gplint`
  in the target project), so you must have gplint installed in a test workspace
  to verify end-to-end.

## Git and branch workflow

- You are authenticated to GitHub via the `gh` CLI. Use `gh pr create`, `gh issue
  create`, `gh pr list`, `gh issue list`, etc. instead of asking the user to create
  PRs or issues through the web UI. Check `gh auth status` if needed.
- Never commit directly to `main`. All development must happen on feature branches.
- Branch naming convention: `issue-<ticket-number>-<short-description>` (e.g.,
  `issue-40-add-gherkin-cucumber-support`). Follow the third option with ticket
  numbers from https://dev.to/jps27cse/github-branching-name-best-practices-49ei.
- Create a branch for each task, implement, test, push, then let the user open a PR.

## Only implement when explicitly asked

- Never write code, modify files, create PRs, or open issues unless the user has
  explicitly asked you to implement.
- Always present a plan first and wait for the user to confirm before making changes.
- If in doubt, ask. Do not volunteer implementation.

## What AI agents must NOT do

- Do NOT add unit tests that exercise VS Code APIs directly (we don't own VS Code).
- Do NOT add unit tests that assert gplint's internal behavior or hardcoded line
  numbers from gplint's rules (we don't own gplint).
- Do NOT upgrade ESLint to v10 without first confirming `eslint-config-airbnb-extended`
  supports it (it currently only supports ESLint 9).
- Do NOT bundle gplint into the VSIX; it is resolved from the user's workspace.
