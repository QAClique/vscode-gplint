import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, it } from "node:test";

import { DiagnosticSeverity } from "vscode-languageserver/node";

import { getRuleLevel } from "../config";
import { ruleErrorsFromThrown, ruleErrorsToDiagnostics } from "../diagnostics";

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
  fixtures.forEach(([file, expectedRule]) => {
    it(`${expectedRule} maps gplint errors to correct LSP positions in ${file}`, async () => {
      const mod = (await import(gplintLinterPath)) as {
        lint: (
          files: string[],
          configuration: Record<string, unknown>,
        ) => Promise<unknown[]>;
      };
      const { lint } = mod;

      const results = await lint([resolve(fixtureDir, file)], cfg);
      assert.ok(results.length > 0, `lint() should return results for ${file}`);

      const firstResult = results[0] as { errors: unknown[] };
      assert.ok(
        firstResult.errors.length > 0,
        `lint() should report errors for ${file}`,
      );

      const err = firstResult.errors[0] as {
        rule?: string;
        line?: number;
        level?: unknown;
      };

      // Contract boundary: gplint must return errors with the fields our mapper consumes.
      // If gplint changes this shape externally, this test fails and we update the adapter.
      assert.ok(err.rule, `gplint error in ${file} should have a rule name`);
      assert.ok(
        typeof err.line === "number" && err.line > 0,
        "gplint should report a positive line number",
      );

      // YOUR FIXTURE, YOUR RULE: assert the correct rule fired on your fixture.
      // If gplint renames the rule or stops firing it, this fails and you update config.
      assert.equal(err.rule, expectedRule);

      const diags = ruleErrorsToDiagnostics([err]);
      assert.equal(diags.length, 1);
      assert.equal(diags[0].source, "gplint");
      assert.equal(diags[0].code, expectedRule); // your fixture's rule preserved as diagnostic code
      assert.equal(diags[0].range.start.line, err.line - 1); // gplint's actual line, 1→0 based

      // Your severity mapping applied to gplint's real level (Warning + Error paths)
      const expectedSeverity =
        getRuleLevel(err.level) === 1
          ? DiagnosticSeverity.Warning
          : DiagnosticSeverity.Error;
      assert.equal(diags[0].severity, expectedSeverity);

      // gplint's RuleErrors wrapper is the thrown shape our adapter consumes.
      const errorsModule = (await import(
        resolve(repoRoot, "node_modules", "gplint", "build", "errors.js")
      )) as { RuleErrors: new (errors: unknown[]) => Error };
      const thrown = new errorsModule.RuleErrors([err]);
      const extracted = ruleErrorsFromThrown(thrown);
      assert.ok(extracted);
      assert.deepEqual(ruleErrorsToDiagnostics(extracted), diags);
    });
  });
});
