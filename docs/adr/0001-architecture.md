# ADR 0001: Architecture — LSP client/server with gplint resolved from user workspace

## Status

Accepted

## Context

The vscode-gplint extension integrates the gplint Gherkin linter into VS Code,
showing lint errors as inline diagnostics (red squiggly lines).

Key design constraints:

- gplint is an external npm package published by the gplint project. We do not
  maintain it, version it independently, or control its rule set.
- gplint is pure ESM and must be imported dynamically at runtime.
- gplint and its peer dependencies (`@cucumber/gherkin`, `@cucumber/messages`)
  need to be resolvable from the user's project, because different projects may
  pin different gplint versions.
- VS Code extensions cannot bundle arbitrary peer dependencies and expect them
  to resolve cleanly in every consumer workspace.

## Decision

The plugin uses a language-server architecture:

1. **VS Code extension client** (`client/src/extension.ts`) activates on
   `gherkin`, `feature`, and `cucumber` languages, starts a `LanguageClient`
   over IPC, and registers `gplint.restart` / `gplint.revalidate` commands.
2. **LSP server** (`server/src/server.ts`) implements the diagnostic pull model
   (`diagnosticPullOptions: { onChange: true, onSave: true }`). On each
   diagnostic request it:
   a. Walks up from the document's directory to find `gplint` in
   `node_modules`, then finds `@cucumber/gherkin` and `@cucumber/messages`
   alongside it.
   b. Dynamically `import()`s those modules (busting module cache per lint run
   to avoid stale rule state).
   c. Parses the Gherkin content via `@cucumber/gherkin`.
   d. Runs all rule files from gplint's `build/rules` directory (plus any
   user-configured `rulesdir`).
   e. Maps gplint rule errors to VS Code `Diagnostic` objects via
   `server/src/diagnostics.ts`.
3. **gplint is NOT bundled** into the VSIX. It is resolved from the user's
   workspace at runtime. The user must run `npm install gplint` in their
   project for the extension to work.

## Consequences

### Positive

- Users can pin any gplint version they want; the plugin adapts.
- No version conflicts between the plugin's bundled gplint and the user's.
- Smaller VSIX (no gplint bundled).
- The plugin stays thin — it is an adapter, not a linter implementation.

### Negative

- The extension shows a warning if gplint is not installed in the workspace.
- Runtime resolution adds a small latency on first lint of each file.
- Dynamic `import()` with cache-busting is slightly unconventional but
  necessary to reset gplint's module-level state between lint runs.

## What we do NOT test

- VS Code itself (host, not ours).
- gplint's rule logic (external dependency).
- `@cucumber/gherkin` / `@cucumber/messages` internals (external dependencies).

We test only the plugin's own code: diagnostics mapping, config loading, and
the contract between gplint's error shape and our LSP diagnostics.

## References

- `docs/adr/0002-test-scope.md` — test scope decision derived from this architecture.
- `AGENTS.md` — agent directives summarizing what we own vs. don't own.
