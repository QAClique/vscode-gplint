import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeEach, describe, it } from "node:test";

import { DiagnosticSeverity } from "vscode-languageserver/node";

import { defaultSettings } from "../../../shared/settings";
import { clearConfigCache } from "../config";
import { createLintRuntime, lintFeature } from "../lint-feature";
import { resetResolution } from "../resolution";

import type { GplintSettings } from "../../../shared/settings";
import type { LintRuntime } from "../lint-feature";

const repoRoot = resolve(process.cwd());
const fixtureDir = resolve(repoRoot, "server", "src", "tests", "fixtures");
const trailingSpacesPath = resolve(fixtureDir, "TrailingSpaces.feature");
const trailingSpacesGherkinPath = resolve(fixtureDir, "TrailingSpaces.gherkin");
const trailingSpacesCucumberPath = resolve(
  fixtureDir,
  "TrailingSpaces.cucumber",
);

interface Logs {
  info: string[];
  warn: string[];
  error: string[];
}

/**
 * Creates a test lint runtime that captures logs and shown warnings
 *
 * @returns runtime callbacks plus captured log arrays and shown warnings
 */
function createRuntime(): {
  runtime: LintRuntime;
  logs: Logs;
  shownWarnings: string[];
} {
  const logs: Logs = { info: [], warn: [], error: [] };
  const shownWarnings: string[] = [];
  return {
    logs,
    shownWarnings,
    runtime: createLintRuntime(
      {
        info: (message: string) => {
          logs.info.push(message);
        },
        warn: (message: string) => {
          logs.warn.push(message);
        },
        error: (message: string) => {
          logs.error.push(message);
        },
      },
      (message: string) => {
        shownWarnings.push(message);
      },
    ),
  };
}

/**
 * Builds gplint settings for a test with optional overrides
 *
 * @param overrides settings fields to replace the defaults
 * @returns complete gplint settings object
 */
function settings(overrides: Partial<GplintSettings> = {}): GplintSettings {
  return {
    ...defaultSettings,
    rulesdir: [...defaultSettings.rulesdir],
    ...overrides,
  };
}

describe("lintFeature", () => {
  beforeEach(() => {
    clearConfigCache();
    resetResolution();
  });

  it("maps gplint rule errors to diagnostics through one interface", async () => {
    const content = await readFile(trailingSpacesPath, "utf-8");
    const { runtime } = createRuntime();

    const result = await lintFeature(
      {
        content,
        documentPath: trailingSpacesPath,
        settings: settings(),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.ok(result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].source, "gplint");
    assert.equal(result.diagnostics[0].code, "no-trailing-spaces");
    assert.equal(result.diagnostics[0].severity, DiagnosticSeverity.Error);
    assert.deepEqual(result.warnings, []);
  });

  it("maps gplint rule errors to diagnostics for .gherkin files", async () => {
    const content = await readFile(trailingSpacesGherkinPath, "utf-8");
    const { runtime } = createRuntime();

    const result = await lintFeature(
      {
        content,
        documentPath: trailingSpacesGherkinPath,
        settings: settings(),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.ok(result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].source, "gplint");
    assert.equal(result.diagnostics[0].code, "no-trailing-spaces");
    assert.equal(result.diagnostics[0].severity, DiagnosticSeverity.Error);
    assert.deepEqual(result.warnings, []);
  });

  it("maps gplint rule errors to diagnostics for .cucumber files", async () => {
    const content = await readFile(trailingSpacesCucumberPath, "utf-8");
    const { runtime } = createRuntime();

    const result = await lintFeature(
      {
        content,
        documentPath: trailingSpacesCucumberPath,
        settings: settings(),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.ok(result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].source, "gplint");
    assert.equal(result.diagnostics[0].code, "no-trailing-spaces");
    assert.equal(result.diagnostics[0].severity, DiagnosticSeverity.Error);
    assert.deepEqual(result.warnings, []);
  });

  it("maps gplint rule errors to diagnostics for uppercase .GHERKIN extension", async () => {
    const content = await readFile(trailingSpacesGherkinPath, "utf-8");
    const { runtime } = createRuntime();
    const upperPath = trailingSpacesGherkinPath.replace(
      /\.gherkin$/,
      ".GHERKIN",
    );

    const result = await lintFeature(
      {
        content,
        documentPath: upperPath,
        settings: settings(),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.ok(result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].source, "gplint");
    assert.equal(result.diagnostics[0].code, "no-trailing-spaces");
    assert.equal(result.diagnostics[0].severity, DiagnosticSeverity.Error);
    assert.deepEqual(result.warnings, []);
  });

  it("returns parse-error diagnostics for invalid Gherkin", async () => {
    const { runtime } = createRuntime();

    const result = await lintFeature(
      {
        content: "Feature: broken\n  Scenario: s\n    Given x\n  NotAKeyword\n",
        documentPath: trailingSpacesPath,
        settings: settings(),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.ok(result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].source, "gplint");
    assert.equal(result.diagnostics[0].code, "parse-error");
    assert.equal(result.diagnostics[0].severity, DiagnosticSeverity.Error);
  });

  it("returns no diagnostics for an empty file", async () => {
    const { runtime } = createRuntime();

    const result = await lintFeature(
      {
        content: "  \n\n",
        documentPath: trailingSpacesPath,
        settings: settings(),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.deepEqual(result, { diagnostics: [], warnings: [] });
  });

  it("returns no diagnostics when disabled without resolving gplint", async () => {
    const { runtime, shownWarnings } = createRuntime();

    const result = await lintFeature(
      {
        content: "Feature: x\n  Scenario: s\n    Given x\n",
        documentPath: join(tmpdir(), "orphan.feature"),
        settings: settings({ enable: false }),
        workspaceFolders: [],
      },
      runtime,
    );

    assert.deepEqual(result, { diagnostics: [], warnings: [] });
    assert.equal(shownWarnings.length, 0);
  });

  it("warns once when gplint is missing from the workspace", async () => {
    const { runtime, logs, shownWarnings } = createRuntime();

    const result = await lintFeature(
      {
        content: "Feature: x\n  Scenario: s\n    Given x\n",
        documentPath: join(tmpdir(), "orphan.feature"),
        settings: settings(),
        workspaceFolders: [],
      },
      runtime,
    );

    assert.deepEqual(result, { diagnostics: [], warnings: [] });
    assert.ok(logs.warn.includes("GPLint library not resolved. Skipping."));
    assert.equal(shownWarnings.length, 1);
    assert.match(shownWarnings[0], /Could not find gplint/);
  });

  it("resolves gplint from a workspace folder with an absolute config path", async () => {
    const content = await readFile(trailingSpacesPath, "utf-8");
    const { runtime } = createRuntime();

    const result = await lintFeature(
      {
        content,
        documentPath: join(tmpdir(), "orphan.feature"),
        settings: settings({ configFile: resolve(fixtureDir, ".gplintrc") }),
        workspaceFolders: [repoRoot],
      },
      runtime,
    );

    assert.ok(result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].code, "no-trailing-spaces");
  });

  it("returns rule warnings when a custom rule crashes", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "gplint-rules-"));
    try {
      const rulesDir = join(tempDir, "rules");
      await mkdir(rulesDir, { recursive: true });
      await writeFile(
        join(rulesDir, "crash-rule.mjs"),
        'export const name = "crash-rule";\nexport function run() {\n  throw new Error("boom");\n}\n',
      );
      const configPath = join(tempDir, ".gplintrc");
      await writeFile(configPath, JSON.stringify({ "crash-rule": "error" }));

      const { runtime, logs } = createRuntime();
      const result = await lintFeature(
        {
          content: "Feature: crash\n  Scenario: s\n    Given x\n",
          documentPath: trailingSpacesPath,
          settings: settings({ configFile: configPath, rulesdir: [rulesDir] }),
          workspaceFolders: [repoRoot],
        },
        runtime,
      );

      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.warnings.length, 1);
      assert.match(result.warnings[0], /Rule 'crash-rule' threw: boom/);
      assert.ok(logs.warn.includes(result.warnings[0]));
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
