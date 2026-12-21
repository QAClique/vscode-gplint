import { DiagnosticSeverity } from "vscode-languageserver/node";

import type { Diagnostic } from "vscode-languageserver/node";

export interface RuleError {
  message: string;
  line?: number;
  column?: number;
  rule?: string;
  [key: string]: unknown;
}

/**
 * Convert gplint's 1-based line/column to a 0-based LSP position.
 * Missing line defaults to 1, missing column defaults to 0;
 * both are clamped to 0 in LSP coordinates. Negatives are clamped to 0.
 * This is the single seam for the 1→0-based conversion that the plugin
 * must get right (ADR 0002).
 */
export function toLspPosition(
  line: number | undefined,
  column: number | undefined,
): { line: number; character: number } {
  const lspLine = Math.max(0, (line ?? 1) - 1);
  const lspCharacter = Math.max(0, (column ?? 0) - 1);
  return { line: lspLine, character: lspCharacter };
}

function toRange(position: { line: number; character: number }): {
  start: { line: number; character: number };
  end: { line: number; character: number };
} {
  return {
    start: position,
    end: { line: position.line, character: Number.MAX_SAFE_INTEGER },
  };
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

export function parseErrorsToDiagnostics(
  parseErrors: Record<string, unknown>[],
): Diagnostic[] {
  return parseErrors.map((error) => {
    const source = error.source as
      { location?: { line?: number; column?: number } } | undefined;
    const line = source?.location?.line ?? 1;
    const column = source?.location?.column ?? 0;
    const message =
      typeof error.message === "string" ? error.message : "Gherkin parse error";
    const position = toLspPosition(line, column);

    return {
      severity: DiagnosticSeverity.Error,
      range: toRange(position),
      message,
      source: "gplint",
      code: "parse-error",
    };
  });
}

export function ruleErrorsToDiagnostics(
  errors: Record<string, unknown>[],
): Diagnostic[] {
  return (
    errors
      // Drop off rules (level 0) so they aren't mislabeled as errors.
      .filter((error) => getRuleLevel(error.level) !== 0)
      .map((error) => {
        const position = toLspPosition(
          error.line as number | undefined,
          error.column as number | undefined,
        );
        const ruleLevel = getRuleLevel(error.level);
        const severity =
          ruleLevel === 1
            ? DiagnosticSeverity.Warning
            : DiagnosticSeverity.Error;

        return {
          severity,
          range: toRange(position),
          message: typeof error.message === "string" ? error.message : "",
          source: "gplint",
          code: typeof error.rule === "string" ? error.rule : undefined,
        };
      })
  );
}
