import { DiagnosticSeverity } from "vscode-languageserver/node";

import { getRuleLevel } from "./config";

import type { Diagnostic } from "vscode-languageserver/node";

export interface RuleError {
  message: string;
  line?: number;
  column?: number;
  rule?: string;
  [key: string]: unknown;
}

/**
 * Converts gplint's 1-based line and column to a 0-based LSP position
 *
 * Missing line defaults to 1 and missing column defaults to 0; both are
 * clamped to 0 in LSP coordinates. This is the single seam for the 1→0
 * conversion the plugin must get right (ADR 0002).
 *
 * @param line gplint's 1-based line number
 * @param column gplint's 1-based column number
 * @returns 0-based LSP position
 */
export function toLspPosition(
  line: number | undefined,
  column: number | undefined,
): { line: number; character: number } {
  const lspLine = Math.max(0, (line ?? 1) - 1);
  const lspCharacter = Math.max(0, (column ?? 0) - 1);
  return { line: lspLine, character: lspCharacter };
}

/**
 * Finds where trailing whitespace begins on a line, if any
 *
 * @param line line text to inspect
 * @returns 0-based index of the first trailing whitespace character, or null when the line has none
 */
function trailingWhitespaceStart(line: string | undefined): number | null {
  if (line === undefined) {
    return null;
  }
  const trimmedLength = line.trimEnd().length;
  return trimmedLength < line.length ? trimmedLength : null;
}

/**
 * Builds an LSP range from a start position to the end of its line
 *
 * @param position 0-based LSP position where the range starts
 * @returns LSP range spanning from position to the end of the line
 */
function toRange(position: { line: number; character: number }): {
  start: { line: number; character: number };
  end: { line: number; character: number };
} {
  return {
    start: position,
    end: { line: position.line, character: Number.MAX_SAFE_INTEGER },
  };
}

/**
 * Normalizes a thrown gplint error into rule error inputs
 *
 * Adapter at the gplint seam: gplint can throw errors carrying getErrors().
 *
 * @param error value thrown by gplint
 * @returns rule error inputs for mapping, or null when the value lacks gplint's payload
 */
export function ruleErrorsFromThrown(
  error: unknown,
): Record<string, unknown>[] | null {
  if (
    !error ||
    typeof (error as { getErrors?: unknown }).getErrors !== "function"
  ) {
    return null;
  }

  const errors = (error as { getErrors: () => unknown }).getErrors();
  return Array.isArray(errors) ? (errors as Record<string, unknown>[]) : null;
}

/**
 * Maps Gherkin parse errors to Error-severity LSP diagnostics
 *
 * @param parseErrors parse error envelopes emitted by @cucumber/gherkin
 * @returns LSP diagnostics tagged with code "parse-error"
 */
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

/**
 * Maps gplint rule errors to LSP diagnostics with severity, source, and rule code
 *
 * Rules configured off (level 0) are dropped so they are not mislabeled as errors.
 *
 * When a rule points inside trailing whitespace (such as no-trailing-spaces,
 * which reports the end of the line), the range is widened to start where
 * the trailing whitespace begins so the squiggle covers the whole run.
 *
 * @param errors gplint rule errors carrying message, position, rule, and level fields
 * @param lines document lines, when available, to refine ranges against trailing whitespace
 * @returns LSP diagnostics for enabled rules
 */
export function ruleErrorsToDiagnostics(
  errors: Record<string, unknown>[],
  lines?: readonly string[],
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
        const whitespaceStart = trailingWhitespaceStart(lines?.[position.line]);
        const start =
          whitespaceStart !== null && position.character >= whitespaceStart
            ? { line: position.line, character: whitespaceStart }
            : position;
        const ruleLevel = getRuleLevel(error.level);
        const severity =
          ruleLevel === 1
            ? DiagnosticSeverity.Warning
            : DiagnosticSeverity.Error;

        return {
          severity,
          range: toRange(start),
          message: typeof error.message === "string" ? error.message : "",
          source: "gplint",
          code: typeof error.rule === "string" ? error.rule : undefined,
        };
      })
  );
}
