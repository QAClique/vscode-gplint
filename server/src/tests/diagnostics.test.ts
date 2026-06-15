import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DiagnosticSeverity } from 'vscode-languageserver/node';

import {
  getRuleLevel,
  parseErrorsToDiagnostics,
  ruleErrorsToDiagnostics,
} from '../diagnostics';

describe('getRuleLevel', () => {
  it('maps off to 0', () => {
    assert.equal(getRuleLevel('off'), 0);
  });

  it('maps warn to 1', () => {
    assert.equal(getRuleLevel('warn'), 1);
  });

  it('maps error to 2', () => {
    assert.equal(getRuleLevel('error'), 2);
  });

  it('maps on to 2', () => {
    assert.equal(getRuleLevel('on'), 2);
  });

  it('passes through numeric values', () => {
    assert.equal(getRuleLevel(0), 0);
    assert.equal(getRuleLevel(1), 1);
    assert.equal(getRuleLevel(2), 2);
    assert.equal(getRuleLevel(3), 3);
  });

  it('handles array config using first element', () => {
    assert.equal(getRuleLevel(['warn', { some: 'config' }]), 1);
  });

  it('maps null to 0', () => {
    assert.equal(getRuleLevel(null), 0);
  });

  it('maps unknown strings to 0', () => {
    assert.equal(getRuleLevel('unknown'), 0);
  });
});

describe('ruleErrorsToDiagnostics', () => {
  it('converts line to 0-indexed LSP position', () => {
    const result = ruleErrorsToDiagnostics([
      {
        message: 'err', line: 3, column: 5, rule: 'my-rule', level: 2,
      },
    ]);
    assert.equal(result[0].range.start.line, 2);
    assert.equal(result[0].range.start.character, 4);
  });

  it('maps level 1 to Warning severity', () => {
    const result = ruleErrorsToDiagnostics([
      {
        message: 'err', line: 1, rule: 'my-rule', level: 1,
      },
    ]);
    assert.equal(result[0].severity, DiagnosticSeverity.Warning);
  });

  it('maps level 2 to Error severity', () => {
    const result = ruleErrorsToDiagnostics([
      {
        message: 'err', line: 1, rule: 'my-rule', level: 2,
      },
    ]);
    assert.equal(result[0].severity, DiagnosticSeverity.Error);
  });

  it('sets source to gplint', () => {
    const result = ruleErrorsToDiagnostics([
      {
        message: 'err', line: 1, rule: 'my-rule', level: 2,
      },
    ]);
    assert.equal(result[0].source, 'gplint');
  });

  it('sets code to rule name', () => {
    const result = ruleErrorsToDiagnostics([
      {
        message: 'err', line: 1, rule: 'my-rule', level: 2,
      },
    ]);
    assert.equal(result[0].code, 'my-rule');
  });

  it('defaults missing line to 0', () => {
    const result = ruleErrorsToDiagnostics([
      { message: 'err', rule: 'r', level: 2 },
    ]);
    assert.equal(result[0].range.start.line, 0);
  });
});

describe('parseErrorsToDiagnostics', () => {
  it('sets severity to Error', () => {
    const result = parseErrorsToDiagnostics([
      { source: { location: { line: 1, column: 1 } }, message: 'bad' },
    ]);
    assert.equal(result[0].severity, DiagnosticSeverity.Error);
  });

  it('preserves the error message', () => {
    const result = parseErrorsToDiagnostics([
      {
        source: { location: { line: 1, column: 1 } },
        message: 'syntax error at line 1',
      },
    ]);
    assert.equal(result[0].message, 'syntax error at line 1');
  });

  it('uses default message when missing', () => {
    const result = parseErrorsToDiagnostics([
      { source: { location: { line: 1, column: 1 } } },
    ]);
    assert.equal(result[0].message, 'Gherkin parse error');
  });
});
