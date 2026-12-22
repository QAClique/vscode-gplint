import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DiagnosticSeverity } from "vscode-languageserver/node";

import {
  parseErrorsToDiagnostics,
  ruleErrorsFromThrown,
  ruleErrorsToDiagnostics,
  toLspPosition,
} from "../diagnostics";

// These are "Tier 1" tests that focus on testing actual functions in the code

describe("ruleErrorsFromThrown", () => {
  it("extracts errors from a gplint error carrying getErrors()", () => {
    const errors = [{ message: "err", line: 1, rule: "r", level: 2 }];
    const result = ruleErrorsFromThrown({ getErrors: () => errors });
    assert.deepEqual(result, errors);
  });

  it("returns null when the error has no getErrors()", () => {
    assert.equal(ruleErrorsFromThrown(new Error("boom")), null);
  });

  it("returns null for non-object values", () => {
    assert.equal(ruleErrorsFromThrown(null), null);
    assert.equal(ruleErrorsFromThrown(undefined), null);
    assert.equal(ruleErrorsFromThrown("boom"), null);
  });

  it("returns null when getErrors() does not return an array", () => {
    assert.equal(
      ruleErrorsFromThrown({ getErrors: () => "not an array" }),
      null,
    );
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

  it("starts a diagnostic inside trailing whitespace at the first trailing-whitespace character", () => {
    const line = "    Given a step with trailing spaces    ";
    const result = ruleErrorsToDiagnostics(
      [
        {
          message: "Trailing spaces are not allowed",
          line: 1,
          column: line.length,
          rule: "no-trailing-spaces",
          level: 2,
        },
      ],
      [line],
    );
    assert.equal(result[0].range.start.character, line.trimEnd().length);
  });

  it("leaves positions before trailing whitespace unchanged", () => {
    const result = ruleErrorsToDiagnostics(
      [{ message: "err", line: 1, column: 2, rule: "r", level: 2 }],
      ["Feature: x  "],
    );
    assert.equal(result[0].range.start.character, 1);
  });

  it("leaves positions unchanged when the line has no trailing whitespace", () => {
    const result = ruleErrorsToDiagnostics(
      [{ message: "err", line: 1, column: 10, rule: "r", level: 2 }],
      ["Feature: x"],
    );
    assert.equal(result[0].range.start.character, 9);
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

describe("toLspPosition", () => {
  it("converts 1-based line/column to 0-based LSP position", () => {
    const result = toLspPosition(3, 5);
    assert.equal(result.line, 2);
    assert.equal(result.character, 4);
  });

  it("defaults missing line to 1 (→ 0) and missing column to 0 (→ 0)", () => {
    const result = toLspPosition(undefined, undefined);
    assert.equal(result.line, 0);
    assert.equal(result.character, 0);
  });

  it("clamps negative line and column to 0", () => {
    const result = toLspPosition(-1, -5);
    assert.equal(result.line, 0);
    assert.equal(result.character, 0);
  });

  it("maps line 1, column 1 to 0, 0", () => {
    const result = toLspPosition(1, 1);
    assert.equal(result.line, 0);
    assert.equal(result.character, 0);
  });

  it("maps line 10, column 20 to 9, 19", () => {
    const result = toLspPosition(10, 20);
    assert.equal(result.line, 9);
    assert.equal(result.character, 19);
  });

  it("handles missing line but present column", () => {
    const result = toLspPosition(undefined, 5);
    assert.equal(result.line, 0);
    assert.equal(result.character, 4);
  });

  it("handles present line but missing column", () => {
    const result = toLspPosition(5, undefined);
    assert.equal(result.line, 4);
    assert.equal(result.character, 0);
  });
});
