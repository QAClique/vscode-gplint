# vscode-gplint

[![CI](https://github.com/QAclique/vscode-gplint/actions/workflows/ci.yml/badge.svg)](https://github.com/QAclique/vscode-gplint/actions/workflows/ci.yml)
[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/qaclique.vscode-gplint?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=qaclique.vscode-gplint)
[![Open VSX](https://img.shields.io/open-vsx/v/qaclique/vscode-gplint?label=Open%20VSX)](https://open-vsx.org/extension/qaclique/vscode-gplint)
[![Node](https://img.shields.io/badge/node-24-green)](https://nodejs.org)
[![VS Code](https://img.shields.io/badge/vscode-%5E1.150.0-blue)](https://code.visualstudio.com)
[![License](https://img.shields.io/badge/license-ISC-blue)](LICENSE)

Integrates [GPLint](https://github.com/gplint/gplint) Gherkin/Feature linting into Visual Studio Code.

## Demo

![GPLint showing a red squiggle in real time when a second Given step should use And](media/demo.gif)

## Features

- Lints `.feature` files as you type
- Diagnostics shown inline in the editor
- Configurable via `.gplintrc` or VS Code settings
- Custom rule support

## Requirements

- VS Code ^1.150.0 (or a compatible fork)
- Node.js 24
- `gplint` npm package installed in your workspace

## Install

Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=qaclique.vscode-gplint) or run:

```bash
ext install qaclique.vscode-gplint
```

### VS Code forks

The extension is also published to [Open VSX](https://open-vsx.org/extension/qaclique/vscode-gplint),
which is the registry used by VSCodium, Cursor, Windsurf/Devin Desktop, Gitpod/Ona,
Theia, and other VS Code-compatible editors. Install it from your fork's Extensions
panel (search for "GPLint"), or from the command line with `ovsx`/your fork's CLI.

## Usage

Once installed, the extension automatically activates when you open `.feature` files. Install `gplint` in your workspace:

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

| Setting             | Default  | Description                                  |
| ------------------- | -------- | -------------------------------------------- |
| `gplint.enable`     | `true`   | Enable or disable the linter                 |
| `gplint.run`        | `onType` | Run on type or on save                       |
| `gplint.configFile` | `""`     | Path to `.gplintrc` (auto-searches if empty) |
| `gplint.rulesdir`   | `[]`     | Additional directories for custom rules      |

## Development

```bash
git clone https://github.com/QAclique/vscode-gplint.git
cd vscode-gplint
npm install
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for full details.

## License

ISC
