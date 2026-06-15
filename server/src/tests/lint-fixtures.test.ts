import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { lint } from 'gplint/build/linter';

import { ruleErrorsToDiagnostics } from '../diagnostics';

const cfg = {
  'no-trailing-spaces': 'error',
  'no-unnamed-features': 'error',
};

const fixtureDir = resolve(process.cwd(), 'server/src/tests/fixtures');

describe('Tier 2 - fixture-based lint integration', () => {
  it('no-trailing-spaces detects trailing whitespace', async () => {
    const results = await lint(
      [resolve(fixtureDir, 'TrailingSpaces.feature')],
      cfg,
    );

    assert.ok(results.length > 0);
    assert.ok(results[0].errors.length > 0);

    const err = results[0].errors[0];
    assert.equal(err.rule, 'no-trailing-spaces');
    assert.equal(err.line, 3);
    assert.equal(err.level, 2);

    const diags = ruleErrorsToDiagnostics(results[0].errors);
    assert.equal(diags[0].source, 'gplint');
    assert.equal(diags[0].code, 'no-trailing-spaces');
    assert.equal(diags[0].range.start.line, 2); // LSP 0-indexed
    assert.equal(diags[0].severity, 1); // Error
  });

  it('no-unnamed-features detects missing feature name', async () => {
    const results = await lint(
      [resolve(fixtureDir, 'UnnamedFeature.feature')],
      cfg,
    );

    assert.ok(results.length > 0);
    assert.ok(results[0].errors.length > 0);

    const err = results[0].errors[0];
    assert.equal(err.rule, 'no-unnamed-features');
    assert.equal(err.line, 1);
    assert.equal(err.level, 2);

    const diags = ruleErrorsToDiagnostics(results[0].errors);
    assert.equal(diags[0].source, 'gplint');
    assert.equal(diags[0].code, 'no-unnamed-features');
    assert.equal(diags[0].range.start.line, 0); // LSP 0-indexed
    assert.equal(diags[0].severity, 1); // Error
  });
});
