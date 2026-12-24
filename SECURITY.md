# Security Policy

## Supported Versions

| Version        | Supported          |
| -------------- | ------------------ |
| Latest release | :white_check_mark: |
| Older releases | :x:                |

Only the latest release of the GPLint VS Code extension receives security updates. Please keep the extension updated through the Visual Studio Code Marketplace or Open VSX.

## Reporting a Vulnerability

We take security seriously. If you discover a security vulnerability, please report it to us **privately** using GitHub's private vulnerability reporting:

👉 https://github.com/QAClique/vscode-gplint/security/advisories/new

Do not file a public issue or discuss the vulnerability publicly until we have had a chance to investigate and fix it.

### What to include

Please include as much of the following as you can:

- A clear description of the vulnerability
- Steps to reproduce it
- The affected version(s) of the extension
- Any relevant stack traces, screenshots, or proof-of-concept code
- The potential impact (e.g., credential exposure, arbitrary code execution)

### What to expect

- We will acknowledge your report within **1 business day**.
- We will provide an initial assessment within **3 business days**.
- For high-severity issues, we aim to release a fix and publish a security advisory within **7 days** of your report. For lower-severity issues, we aim to do so within **30 days**.
- We will keep you informed as we investigate and work on a fix.
- We will credit you in the release notes if you wish (please let us know your preferred name/GitHub handle).

## Scope

### In scope

- The GPLint VS Code extension source code in this repository
- The extension's update and installation mechanism via the Marketplace/Open VSX

### Out of scope

- Vulnerabilities in gplint itself (external npm package resolved from your workspace)
- Vulnerabilities in VS Code or its extensions host
- Issues requiring physical access or social engineering

## Disclosure

Once a fix is ready, we will:

1. Publish a new version of the extension with the fix
2. Add a security advisory on GitHub

We will share the draft security advisory with you before publication and agree the disclosure date with you. Please do not disclose the vulnerability publicly until the fixed release and security advisory are published. If we cannot resolve the issue within the timeline above, we will agree an alternative disclosure date with you.

## Contact

For non-security questions or help using the extension, please open a regular GitHub issue instead of using the security advisory flow.
