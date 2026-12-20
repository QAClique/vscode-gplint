import { DiagnosticSeverity } from "vscode-languageserver/node";

import type { Diagnostic } from "vscode-languageserver/node";

export interface RuleError {
  message: string;
  line?: number;
  column?: number;
  rule?: string;
  [key: string]: unknown;
}

export function getRuleLevel(ruleConfig: unknown): number {
  const level = Array.isArray(ruleConfig) ? ruleConfig[0] : ruleConfig;
  if (level === null) return 0;

  if (typeof level === "number") return level;

  const levelStr = String(level).toLowerCase();
  switch (levelStr) {
    case "off":
      return 0;
    case "warn":
      return 1;
    case "error":
    case "on":
      return 2;
    default: {
      const num = Number(level);
      return Number.isNaN(num) ? 0 : num;
    }
  }
}

export function parseErrorsToDiagnostics(parseErrors: any[]): Diagnostic[] {
  return parseErrors.map((error) => {
    const line = error.source?.location?.line ?? 1;
    const column = error.source?.location?.column ?? 0;
    const message = error.message ?? "Gherkin parse error";

    return {
      severity: DiagnosticSeverity.Error,
      range: {
        start: {
          line: Math.max(0, line - 1),
          character: Math.max(0, column - 1),
        },
        end: {
          line: Math.max(0, line - 1),
          character: Number.MAX_SAFE_INTEGER,
        },
      },
      message,
      source: "gplint",
      code: "parse-error",
    };
  });
}

export function ruleErrorsToDiagnostics(errors: any[]): Diagnostic[] {
  return (
    errors
      // Drop off rules (level 0) so they aren't mislabeled as errors.
      .filter((error) => getRuleLevel(error.level) !== 0)
      .map((error) => {
        const line = Math.max(0, (error.line ?? 1) - 1);
        const column = Math.max(0, (error.column ?? 1) - 1);
        const severity =
          error.level === 1
            ? DiagnosticSeverity.Warning
            : DiagnosticSeverity.Error;

        return {
          severity,
          range: {
            start: { line, character: column },
            end: { line, character: Number.MAX_SAFE_INTEGER },
          },
          message: error.message,
          source: "gplint",
          code: error.rule,
        };
      })
  );
}
