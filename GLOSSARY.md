# vscode-gplint domain glossary

Canonical terms for the GPLint VS Code extension. Implementation-free.

## Terms

- **feature file** — a `.feature`, `.gherkin`, or `.cucumber` source document that gplint lints.
- **gplint** — the external Gherkin linter npm package. Resolved from the user's workspace at runtime; not bundled, not versioned by this plugin.
- **rule** — a single gplint rule file in `build/rules`, exporting `name` and `run(gherkinData, config) -> RuleError[]`.
- **RuleError** — the object a rule reports: `{ message, line?, column?, rule?, ... }`. Line/column are gplint's 1-based positions.
- **configuration** — the rule enablement map (`.gplintrc` JSON, comments stripped), keyed by rule name with values like `"error"`, `["warn", {...}]`, `0`.
- **resolved paths** — the on-disk locations of `gplint`, `@cucumber/gherkin`, and `@cucumber/messages` found by walking up `node_modules` from the document's directory, stopping at the containing workspace folder.
- **cache bust** — a per-lint-run counter appended to a dynamic `import()` URL so gplint's module-level state resets between runs.
- **diagnostic** — a VS Code LSP `Diagnostic`: 0-based line/character, `source: "gplint"`, `code: rule`, severity mapped from rule level (1 → Warning, 2 → Error).
- **parse error** — a `@cucumber/gherkin` parse failure reported as an envelope with `parseError`, mapped to an Error-severity diagnostic with `code: "parse-error"`.
- **orchestrator** — the deep module that wires resolution → config → parse → rule-runner → diagnostics for each lint request; the server module is the LSP adapter over its interface.
- **rule crash** — a rule's `run()` throwing an exception during execution. Rule crashes are caught and reported as rule warnings, not as diagnostics.
- **rule warning** — a string produced when a rule crashes, describing which rule threw and why. Returned by the rule runner alongside errors so crashes are observable and testable.
