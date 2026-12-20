import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DiagnosticSeverity } from "vscode-languageserver/node";

import {
  getRuleLevel,
  parseErrorsToDiagnostics,
  ruleErrorsToDiagnostics,
} from "../diagnostics";

// These are "Tier 1" tests that focus on testing actual functions in the code

describe("getRuleLevel", () => {
  const cases: [string, unknown, number][] = [
    ["off", "off", 0],
    ["warn", "warn", 1],
    ["error", "error", 2],
    ["on", "on", 2],
    ["null", null, 0],
    ["unknown string", "unknown", 0],
    ["numeric 0", 0, 0],
    ["numeric 1", 1, 1],
    ["numeric 2", 2, 2],
    ["array config", ["warn", { some: "config" }], 1],
  ];

  cases.forEach(([label, input, expected]) => {
    it(`maps ${label} to ${expected}`, () => {
      assert.equal(getRuleLevel(input), expected);
    });
  });
});

describe("ruleErrorsToDiagnostics", () => {
  const severityCases: [string, number, DiagnosticSeverity][] = [
    ["level 1 (Warning)", 1, DiagnosticSeverity.Warning],
    ["level 2 (Error)", 2, DiagnosticSeverity.Error],
  ];

  severityCases.forEach(([label, level, expected]) => {
    it(`maps ${label}`, () => {
      const result = ruleErrorsToDiagnostics([
        {
          message: "err",
          line: 1,
          rule: "r",
          level,
        },
      ]);
      assert.equal(result[0].severity, expected);
    });
  });

  it("converts line/column to 0-indexed LSP positions and sets source/code", () => {
    const result = ruleErrorsToDiagnostics([
      {
        message: "err",
        line: 3,
        column: 5,
        rule: "my-rule",
        level: 2,
      },
    ]);
    assert.equal(result[0].range.start.line, 2);
    assert.equal(result[0].range.start.character, 4);
    assert.equal(result[0].source, "gplint");
    assert.equal(result[0].code, "my-rule");
  });

  it("defaults missing line to 0", () => {
    const result = ruleErrorsToDiagnostics([
      { message: "err", rule: "r", level: 2 },
    ]);
    assert.equal(result[0].range.start.line, 0);
  });

  it("filters out level-0 (off) errors", () => {
    const result = ruleErrorsToDiagnostics([
      { message: "err", rule: "r", level: 0 },
    ]);
    assert.equal(result.length, 0);
  });

  it("keeps non-zero levels while filtering level 0", () => {
    const result = ruleErrorsToDiagnostics([
      { message: "off", rule: "r1", level: 0 },
      { message: "warn", rule: "r2", level: 1 },
      { message: "err", rule: "r3", level: 2 },
    ]);
    assert.equal(result.length, 2);
    assert.equal(result[0].severity, DiagnosticSeverity.Warning);
    assert.equal(result[1].severity, DiagnosticSeverity.Error);
  });
});

describe("parseErrorsToDiagnostics", () => {
  it("sets severity to Error", () => {
    const result = parseErrorsToDiagnostics([
      { source: { location: { line: 1, column: 1 } }, message: "bad" },
    ]);
    assert.equal(result[0].severity, DiagnosticSeverity.Error);
  });

  it("preserves the error message", () => {
    const result = parseErrorsToDiagnostics([
      {
        source: { location: { line: 1, column: 1 } },
        message: "syntax error at line 1",
      },
    ]);
    assert.equal(result[0].message, "syntax error at line 1");
  });

  it("uses default message when missing", () => {
    const result = parseErrorsToDiagnostics([
      { source: { location: { line: 1, column: 1 } } },
    ]);
    assert.equal(result[0].message, "Gherkin parse error");
  });
});
