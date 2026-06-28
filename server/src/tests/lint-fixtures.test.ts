import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ruleErrorsToDiagnostics } from '../diagnostics';

const { lint } = createRequire(resolve(process.cwd(), 'noop.js'))(
  './node_modules/gplint/build/linter.js',
);

const cfg = {
  'no-trailing-spaces': 'error',
  'no-unnamed-features': 'error',
};

const fixtureDir = resolve(process.cwd(), 'server/src/tests/fixtures');

const fixtures = [
  ['TrailingSpaces.feature', 'no-trailing-spaces', 3, 2] as const,
  ['UnnamedFeature.feature', 'no-unnamed-features', 1, 0] as const,
];

describe('Tier 2 - fixture-based lint integration', () => {
  fixtures.forEach(([file, rule, line, startLine]) => {
    it(`${rule} detects violation in ${file}`, async () => {
      const results = await lint([resolve(fixtureDir, file)], cfg);

      assert.ok(results.length > 0);
      assert.ok(results[0].errors.length > 0);

      const err = results[0].errors[0];
      assert.equal(err.rule, rule);
      assert.equal(err.line, line);
      assert.equal(err.level, 2);

      const diags = ruleErrorsToDiagnostics(results[0].errors);
      assert.equal(diags[0].source, 'gplint');
      assert.equal(diags[0].code, rule);
      assert.equal(diags[0].range.start.line, startLine);
      assert.equal(diags[0].severity, 1);
    });
  });
});
