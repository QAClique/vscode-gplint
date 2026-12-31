# Manual Testing

This document covers release verification steps that cannot be automated:
VS Code activation behavior (language ID mapping, document selector matching,
activation events) for `.gherkin` and `.cucumber` files.

Automated unit tests (`npm test`) cover the server-side lint pipeline, which is
extension-agnostic. What remains is proving VS Code actually activates the
language server for those file extensions — that requires a real VS Code
instance (F5).

## Prerequisites

- VS Code (or a compatible fork such as VSCodium/Cursor) installed
- The Extension Development Host is used via `F5`, which launches a new VS Code
  window with the extension loaded from source. No extra extension is required
  beyond what VS Code ships.

## Release verification checklist

Run these checks for every release that changes activation behavior:

1. **`.feature` file (regression check)**
   - Open a `.feature` file containing a lint error (e.g. trailing spaces).
   - Confirm red squiggly lines appear and a Problems panel entry is logged.
   - Confirm an empty or valid `.feature` file produces no diagnostics.

2. **`.gherkin` file (new)**
   - Open a `.gherkin` file containing a lint error.
   - Confirm red squiggly lines appear and a Problems panel entry is logged.
   - Confirm an empty or valid `.gherkin` file produces no diagnostics.

3. **`.cucumber` file (new)**
   - Open a `.cucumber` file containing a lint error.
   - Confirm red squiggly lines appear and a Problems panel entry is logged.
   - Confirm an empty or valid `.cucumber` file produces no diagnostics.

4. **Commands still work**
   - Run `GPLint: Restart GPLint Server` from the Command Palette.
   - Run `GPLint: Revalidate All Files` from the Command Palette.
   - Confirm no errors appear in the GPLint output channel.

5. **No extension takeover**
   - Confirm `.gherkin`/`.cucumber` files still work alongside other extensions
     that may claim those extensions (if any). GPLint should only add linting
     diagnostics, not prevent other extensions from functioning.

## How to run F5

1. Open this repo in VS Code.
2. Press `F5` (or use **Run > Start Debugging**).
3. A new Extension Development Host window opens with GPLint loaded.
4. Open test `.feature` / `.gherkin` / `.cucumber` files in that window and
   verify the checklist above.

## What we deliberately do not test here

- gplint's internal rule behavior (we don't own gplint).
- Hardcoded gplint line numbers or rule names (contract boundary only).
- VS Code APIs directly (unit tests cannot run a VS Code host).
