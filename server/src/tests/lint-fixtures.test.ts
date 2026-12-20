import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, it } from "node:test";

import { ruleErrorsToDiagnostics } from "../diagnostics";

const repoRoot = resolve(process.cwd());
const gplintLinterPath = resolve(
  repoRoot,
  "node_modules",
  "gplint",
  "build",
  "linter.js",
);
const fixtureDir = resolve(repoRoot, "server", "src", "tests", "fixtures");

const cfg = {
  "no-trailing-spaces": "error",
  "no-unnamed-features": "error",
};

const fixtures = [
  ["TrailingSpaces.feature", "no-trailing-spaces"],
  ["UnnamedFeature.feature", "no-unnamed-features"],
] as const;

describe("Tier 2 - contract test: gplint error → LSP diagnostic mapping", () => {
  fixtures.forEach(([file, rule]) => {
    it(`${rule} maps gplint errors to correct LSP positions in ${file}`, async () => {
      const mod = (await import(gplintLinterPath)) as {
        lint: (
          files: string[],
          configuration: Record<string, unknown>,
        ) => Promise<
          { errors: { rule: string; line: number; level: number }[] }[]
        >;
      };
      const { lint } = mod;

      const results = await lint([resolve(fixtureDir, file)], cfg);
      assert.ok(results.length > 0, `lint() should return results for ${file}`);
      assert.ok(
        results[0].errors.length > 0,
        `lint() should report errors for ${file}`,
      );

      const err = results[0].errors[0];
      assert.equal(err.rule, rule);
      assert.ok(
        typeof err.line === "number" && err.line > 0,
        "gplint should report a positive line number",
      );
      assert.equal(err.level, 2, "error-level rules should map to level 2");

      const diags = ruleErrorsToDiagnostics([err]);
      assert.equal(diags.length, 1);
      assert.equal(diags[0].source, "gplint");
      assert.equal(diags[0].code, rule);
      // gplint reports 1-based lines; LSP diagnostics use 0-based positions
      assert.equal(diags[0].range.start.line, err.line - 1);
      // level 2 → DiagnosticSeverity.Error (= 1)
      assert.equal(diags[0].severity, 1);
    });
  });
});
