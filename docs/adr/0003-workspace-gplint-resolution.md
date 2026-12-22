# One gplint per workspace: resolve once per server, not per document

A workspace is expected to standardize on one gplint version and one rule
configuration; projects in a monorepo that disagree on either are considered
misconfigured. The LSP server therefore resolves gplint once per process
(module-level `resolvedPaths` in `resolution.ts`) and intentionally does not
re-resolve per document or per workspace folder.

## Considered options

- **Per-document resolution** — walk up from each feature file's directory and
  keep one gplint/config cache per package. Rejected: it adds cache lifecycle
  and reset complexity to support a workspace shape we do not want to support.
