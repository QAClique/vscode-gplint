# vscode-gplint

[![CI](https://github.com/QAclique/vscode-gplint/actions/workflows/ci.yml/badge.svg)](https://github.com/QAclique/vscode-gplint/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-24-green)](https://nodejs.org)
[![VS Code](https://img.shields.io/badge/vscode-%5E1.124.0-blue)](https://code.visualstudio.com)
[![License](https://img.shields.io/badge/license-ISC-blue)](LICENSE)

Integrates [GPLint](https://github.com/qaclique/gplint) Gherkin/Feature linting into Visual Studio Code.

## Features

- Lints `.feature` files as you type
- Diagnostics shown inline in the editor
- Configurable via `.gplintrc` or VS Code settings
- Custom rule support

## Requirements

- VS Code ^1.124.0
- Node.js 24
- `gplint` npm package installed in your workspace

## Install

Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=QAclique.vscode-gplint) or run:

```bash
ext install qaclique.vscode-gplint
```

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
git clone <repo>
cd vscode-gplint
npm install
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for full details.

## License

ISC
