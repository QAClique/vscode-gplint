# vscode-gplint

[![CI](https://github.com/QAclique/vscode-gplint/actions/workflows/ci.yml/badge.svg)](https://github.com/QAclique/vscode-gplint/actions/workflows/ci.yml)
[![Coverage Status](https://coveralls.io/repos/github/QAClique/vscode-gplint/badge.svg?branch=main)](https://coveralls.io/github/QAClique/vscode-gplint?branch=main)
[![VS Code Marketplace](https://vsmarketplacebadges.dev/version-short/qaclique.vscode-gplint.svg)](https://marketplace.visualstudio.com/items?itemName=qaclique.vscode-gplint)
[![Open VSX](https://img.shields.io/open-vsx/v/qaclique/vscode-gplint?label=Open%20VSX)](https://open-vsx.org/extension/qaclique/vscode-gplint)
[![VS Code](https://img.shields.io/badge/vscode-%5E1.101.0-blue)](https://code.visualstudio.com)
[![License](https://img.shields.io/badge/license-ISC-blue)](LICENSE)

Integrates [GPLint](https://github.com/gplint/gplint) Gherkin/Feature linting into Visual Studio Code.

## Demo

![GPLint showing a red squiggle in real time when a second Given step should use And](media/demo.gif)

## Features

- Lints `.feature`, `.gherkin`, and `.cucumber` files as you type
- Diagnostics shown inline in the editor
- Configurable via `.gplintrc` or VS Code settings
- Custom rule support

## Requirements

- VS Code ^1.101.0 (or a compatible fork)
- `gplint` npm package installed in your workspace

No separate Node.js installation is required to use the extension; it runs on
the Node.js runtime built into VS Code.

## Install

Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=qaclique.vscode-gplint) or run:

```bash
ext install qaclique.vscode-gplint
```

### VS Code forks

The extension is also published to [Open VSX](https://open-vsx.org/extension/qaclique/vscode-gplint),
which is the registry used by VSCodium, Cursor, Windsurf/Devin Desktop, Gitpod/Ona,
Theia, and other VS Code-compatible editors. Install it from your fork's Extensions
panel (search for "GPLint"), or from the command line with `ovsx` or your
fork's CLI.

## Usage

Once installed, the extension automatically activates when you open `.feature`, `.gherkin`, or `.cucumber` files. Install `gplint` in your workspace:

```bash
npm install gplint
```

Configure rules in `.gplintrc` at your project root:

```json
{
  "no-trailing-spaces": "error",
  "no-unnamed-features": "error"
}
```

### Settings

| Setting             | Default | Description                                  |
| ------------------- | ------- | -------------------------------------------- |
| `gplint.enable`     | `true`  | Enable or disable the linter                 |
| `gplint.configFile` | `""`    | Path to `.gplintrc` (auto-searches if empty) |
| `gplint.rulesdir`   | `[]`    | Additional directories for custom rules      |

## Development

Development requires Node.js 22+ and npm (CI uses Node.js 24).

```bash
git clone https://github.com/QAclique/vscode-gplint.git
cd vscode-gplint
npm install
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for full details.

## License

ISC
