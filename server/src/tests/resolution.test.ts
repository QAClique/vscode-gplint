import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { defaultSettings } from "../../../shared/settings";
import { clearConfigCache, loadConfig } from "../config";
import { createLintRuntime, lintFeature } from "../lint-feature";
import {
  findWorkspaceFolder,
  isWithinDir,
  resetResolution,
  walkUp,
} from "../resolution";

import type { LintRuntime } from "../lint-feature";

/**
 * Creates a lint runtime that captures log messages for assertions
 *
 * @param logs arrays collecting info, warn, and error log messages
 * @returns runtime wired to the provided log arrays
 */
function createRuntime(logs: {
  info: string[];
  warn: string[];
  error: string[];
}): LintRuntime {
  return createLintRuntime({
    info: (message: string) => {
      logs.info.push(message);
    },
    warn: (message: string) => {
      logs.warn.push(message);
    },
    error: (message: string) => {
      logs.error.push(message);
    },
  });
}

describe("workspace boundaries", () => {
  it("checks whether a path is inside a directory", () => {
    assert.equal(isWithinDir("/work/repo/a.feature", "/work/repo"), true);
    assert.equal(isWithinDir("/work/repo", "/work/repo"), true);
    assert.equal(isWithinDir("/work/repo-two/a.feature", "/work/repo"), false);
    assert.equal(isWithinDir("/work", "/work/repo"), false);
  });

  it("finds the deepest workspace folder containing a document", () => {
    const folder = findWorkspaceFolder(
      "/work/repo/packages/app/features/a.feature",
      ["/work/repo", "/work/repo/packages/app", "/other"],
    );
    assert.equal(folder, "/work/repo/packages/app");
    assert.equal(
      findWorkspaceFolder("/work/other/a.feature", ["/work/repo"]),
      null,
    );
  });

  it("stops walking up at the boundary directory", async () => {
    const base = await mkdtemp(join(tmpdir(), "gplint-walk-"));
    try {
      const workspace = join(base, "workspace");
      const nested = join(workspace, "features");
      await mkdir(nested, { recursive: true });
      await mkdir(join(base, "node_modules", "gplint"), { recursive: true });

      /**
       * Checks whether node_modules/gplint exists in a directory
       *
       * @param dir directory to inspect
       * @returns true when node_modules/gplint exists directly under dir
       */
      const hasGplint = async (dir: string): Promise<boolean> => {
        try {
          await access(join(dir, "node_modules", "gplint"));
          return true;
        } catch {
          return false;
        }
      };

      assert.equal(await walkUp(nested, hasGplint, workspace), null);
      assert.equal(await walkUp(nested, hasGplint, base), base);
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });

  it("does not load a config file above the workspace boundary", async () => {
    const base = await mkdtemp(join(tmpdir(), "gplint-config-"));
    try {
      const workspace = join(base, "workspace");
      const nested = join(workspace, "features");
      await mkdir(nested, { recursive: true });
      await writeFile(join(base, ".gplintrc"), '{ "outer-rule": "error" }');
      clearConfigCache();

      const blocked = await loadConfig(nested, ".gplintrc", workspace);
      assert.deepEqual(blocked, {});

      await writeFile(
        join(workspace, ".gplintrc"),
        '{ "inner-rule": "error" }',
      );
      clearConfigCache();
      const found = await loadConfig(nested, ".gplintrc", workspace);
      assert.deepEqual(found, { "inner-rule": "error" });
    } finally {
      clearConfigCache();
      await rm(base, { recursive: true, force: true });
    }
  });

  it("rejects relative config names that resolve outside the boundary", async () => {
    const base = await mkdtemp(join(tmpdir(), "gplint-config-escape-"));
    try {
      const workspace = join(base, "workspace");
      const nested = join(workspace, "features");
      await mkdir(nested, { recursive: true });
      await writeFile(join(base, ".gplintrc"), '{ "outer-rule": "error" }');
      clearConfigCache();

      const config = await loadConfig(nested, "../../.gplintrc", workspace);
      assert.deepEqual(config, {});
    } finally {
      clearConfigCache();
      await rm(base, { recursive: true, force: true });
    }
  });

  it("keys the config cache by boundary directory", async () => {
    const base = await mkdtemp(join(tmpdir(), "gplint-config-cache-"));
    try {
      const workspace = join(base, "workspace");
      const nested = join(workspace, "features");
      await mkdir(nested, { recursive: true });
      await writeFile(join(base, ".gplintrc"), '{ "outer-rule": "error" }');
      clearConfigCache();

      const scoped = await loadConfig(nested, ".gplintrc", workspace);
      const wide = await loadConfig(nested, ".gplintrc", base);
      assert.deepEqual(scoped, {});
      assert.deepEqual(wide, { "outer-rule": "error" });
    } finally {
      clearConfigCache();
      await rm(base, { recursive: true, force: true });
    }
  });

  it("does not resolve gplint from outside the workspace folder", async () => {
    const base = await mkdtemp(join(tmpdir(), "gplint-boundary-"));
    try {
      const workspace = join(base, "workspace");
      const features = join(workspace, "features");
      await mkdir(features, { recursive: true });
      await mkdir(join(base, "node_modules", "gplint"), { recursive: true });
      resetResolution();

      const logs = {
        info: [] as string[],
        warn: [] as string[],
        error: [] as string[],
      };
      const result = await lintFeature(
        {
          content: "Feature: x\n  Scenario: s\n    Given x\n",
          documentPath: join(features, "sample.feature"),
          settings: { ...defaultSettings, rulesdir: [] },
          workspaceFolders: [workspace],
        },
        createRuntime(logs),
      );

      assert.deepEqual(result, { diagnostics: [], warnings: [] });
      assert.ok(!logs.warn.some((message) => message.includes("Found gplint")));
      assert.ok(logs.warn.includes("GPLint library not resolved. Skipping."));
    } finally {
      resetResolution();
      await rm(base, { recursive: true, force: true });
    }
  });
});
