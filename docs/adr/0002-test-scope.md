# ADR 0002: Test scope — plugin code only; contract tests at the gplint boundary

## Status

Accepted

## Context

ADR 0001 establishes that the plugin owns the VS Code client, the LSP server,
and diagnostics mapping, but does NOT own VS Code or gplint.

Future AI agents have historically argued about adding unit tests to "the client
side" (VS Code) or "to gplint itself." Both are external to this repository and
testing them provides no value:

- Testing VS Code is testing Microsoft's product; if VS Code breaks, that's not
  our bug to fix.
- Testing gplint's rules is testing the gplint project's code; if gplint
  misreports a line, that's a gplint bug, not ours.

However, the plugin's _entire purpose_ is to translate gplint's output into
VS Code diagnostics. If we don't test that translation at all, we are not
verifying the one thing the plugin must get right: **gplint's reported line
number → VS Code's 0-based LSP position.**

## Decision

Two test tiers:

### Tier 1 — Unit tests for pure plugin functions

Location: `server/src/tests/diagnostics.test.ts`

Tests `getRuleLevel()` (in `server/src/tests/config.test.ts`),
`parseErrorsToDiagnostics()`, `ruleErrorsFromThrown()`, and
`ruleErrorsToDiagnostics()` with synthetic inputs. These functions have no
external dependencies and are fully under our control. Target: high coverage
(lines + branches).

### Tier 2 — Contract tests at the gplint boundary

Location: `server/src/tests/lint-fixtures.test.ts`

Loads gplint's `linter.js` via dynamic `import()` (ESM), runs it against
`.feature` fixtures, and asserts:

- `lint()` returns results with `.rule`, `.line`, `.level` fields.
- The **actual** line gplint reports (not a hardcoded assumption) is passed
  through `ruleErrorsToDiagnostics()`.
- `diagnostic.range.start.line === gplintLine - 1` (1-based → 0-based LSP
  conversion is correct for whatever gplint returns).
- `diagnostic.source === 'gplint'`, `diagnostic.code === rule`, severity
  mapping (`level 1 → Warning`, `level 2 → Error`).

This verifies the end-to-end translation contract without asserting gplint's
internal line-numbering decisions.

## What we never test

| What                         | Why                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| VS Code host APIs            | We don't own VS Code; F5 manual verification is the E2E gate.                        |
| gplint rule logic            | External package; gplint maintains its own tests.                                    |
| gplint internal line numbers | We assert our mapping against whatever gplint returns, not against hardcoded values. |

## Consequences

### Positive

- Tests are fast, deterministic, and not dependent on gplint's internal
  implementation details.
- If gplint changes its line reporting, the contract test still passes because
  it reads gplint's actual output rather than assuming it.
- If our diagnostics mapping breaks (wrong line, wrong source, wrong code),
  the test fails immediately.

### Negative

- Contract tests exercise gplint, so a breaking gplint change could cause test
  failures that are "not our bug." This is acceptable — it signals that the
  adapter needs updating.

## References

- `docs/adr/0001-architecture.md` — architecture decision this test scope derives from.
- `AGENTS.md` — agent directives including "what AI agents must NOT do."
