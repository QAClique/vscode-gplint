import path from "node:path";

import { includeIgnoreFile } from "@eslint/compat";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import { configs, plugins, rules } from "eslint-config-airbnb-extended";
import prettier from "eslint-config-prettier";

const gitignorePath = path.resolve(".", ".gitignore");

const jsConfig = defineConfig([
  // ESLint recommended config
  {
    name: "js/config",
    ...js.configs.recommended,
  },
  // Stylistic plugin
  plugins.stylistic,
  // Import X plugin
  plugins.importX,
  // Airbnb base recommended config
  ...configs.base.recommended,
  // Strict import rules
  rules.base.importsStrict,
]);

const nodeConfig = defineConfig([
  // Node plugin
  plugins.node,
  // Airbnb Node recommended config
  ...configs.node.recommended,
]);

const typescriptConfig = defineConfig([
  // TypeScript ESLint plugin
  plugins.typescriptEslint,
  // Airbnb base TypeScript config
  ...configs.base.typescript,
  // Strict TypeScript rules
  rules.typescript.typescriptEslintStrict,
]);

export default defineConfig([
  // Ignore files and folders listed in .gitignore
  includeIgnoreFile(gitignorePath),
  // JavaScript config
  ...jsConfig,
  // Node config
  ...nodeConfig,
  // TypeScript config
  ...typescriptConfig,
  // Prettier: disables ESLint rules that conflict with Prettier formatting.
  ...[prettier],
  {
    rules: {
      "no-await-in-loop": "off",
      "@stylistic/max-len": ["error", { code: 120, tabWidth: 2 }],
      "@typescript-eslint/no-explicit-any": "off",
      // `vscode` is provided by the VS Code host at runtime (not an npm package),
      // and this config file itself imports dev-only tooling (eslint, @eslint/*, etc.).
      // Those are all legitimate in a VS Code extension, so disable the
      // extraneous-dependencies rule.
      "import-x/no-extraneous-dependencies": "off",
    },
    settings: {
      node: {
        version: ">=24.0.0",
      },
    },
  },
]);
