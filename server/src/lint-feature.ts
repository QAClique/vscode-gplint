import { dirname, resolve } from "node:path";

import { loadConfig } from "./config";
import {
  parseErrorsToDiagnostics,
  ruleErrorsFromThrown,
  ruleErrorsToDiagnostics,
} from "./diagnostics";
import { parseGherkinContent } from "./gherkin";
import {
  getResolvedPaths,
  resolveDocumentBoundary,
  resolveGplintLibrary,
} from "./resolution";
import { runRules } from "./rule-runner";

import type { Diagnostic } from "vscode-languageserver/node";

import type { GplintSettings } from "../../shared/settings";
import type { GherkinDeps } from "./gherkin";
import type { Logger } from "./resolution";

export interface LintLogger extends Logger {
  /** Logs an error message */
  error: (message: string) => void;
}

export interface LintRuntime {
  /** Logger used for pipeline info, warning, and error messages */
  logger: LintLogger;
  /** Shows a warning to the user, such as when gplint is missing */
  showWarning?: (message: string) => void;
}

/**
 * Creates a LintRuntime from a logger and optional warning callback
 *
 * @param logger logger used for pipeline info, warning, and error messages
 * @param showWarning optional callback to show a warning to the user
 * @returns LintRuntime wiring the logger and warning callback together
 */
export function createLintRuntime(
  logger: LintLogger,
  showWarning?: (message: string) => void,
): LintRuntime {
  return { logger, showWarning };
}

export interface LintFeatureInput {
  content: string;
  documentPath: string;
  settings: GplintSettings;
  workspaceFolders: string[];
}

export interface LintResult {
  diagnostics: Diagnostic[];
  warnings: string[];
}

let cacheBust = 0;

/**
 * Creates an empty lint result with no diagnostics or warnings
 *
 * @returns lint result with empty diagnostic and warning arrays
 */
function emptyResult(): LintResult {
  return { diagnostics: [], warnings: [] };
}

/**
 * Runs the full gplint diagnostic pipeline for one feature document
 *
 * Deep module for the diagnostic pipeline: resolution → config → parse →
 * rule-runner → diagnostics. server.ts is the LSP adapter that calls this.
 *
 * @param input document content, path, settings, and workspace folders
 * @param runtime logger and optional warning callback for host UI feedback
 * @returns LSP diagnostics for the document and any rule warnings
 */
export async function lintFeature(
  input: LintFeatureInput,
  runtime: LintRuntime,
): Promise<LintResult> {
  const { content, documentPath, settings, workspaceFolders } = input;
  const { logger, showWarning } = runtime;
  const lines = content.split(/\r?\n/);

  if (!settings.enable) {
    return emptyResult();
  }

  try {
    logger.info(`Resolving gplint for: ${documentPath}`);
    const resolved = await resolveGplintLibrary(
      documentPath,
      workspaceFolders,
      logger,
      showWarning,
    );
    if (!resolved) {
      logger.warn("GPLint library not resolved. Skipping.");
      return emptyResult();
    }

    const paths = getResolvedPaths();
    if (!paths?.gherkin || !paths?.messages) {
      logger.warn("GPLint library not fully resolved. Skipping.");
      return emptyResult();
    }

    logger.info(`Linting document (${content.length} chars)...`);
    const gherkinDeps: GherkinDeps = {
      gherkin: paths.gherkin,
      messages: paths.messages,
    };
    const { gherkinData, parseErrors } = parseGherkinContent(
      content,
      documentPath,
      gherkinDeps,
    );

    if (parseErrors.length > 0) {
      return {
        diagnostics: parseErrorsToDiagnostics(parseErrors),
        warnings: [],
      };
    }

    const file = gherkinData.file as { lines: string[] } | undefined;
    const hasEmptyFile =
      !file || file.lines.every((l: string) => l.trim() === "");

    if (!gherkinData.feature && hasEmptyFile) {
      return emptyResult();
    }

    const documentDir = dirname(resolve(documentPath));
    const workspaceBoundary = resolveDocumentBoundary(
      documentPath,
      workspaceFolders,
    );
    const configFileName = settings.configFile || ".gplintrc";
    const config = await loadConfig(
      documentDir,
      configFileName,
      workspaceBoundary,
    );
    const additionalRulesDirs =
      settings.rulesdir.length > 0 ? settings.rulesdir : undefined;

    const rulesDirs = [paths.rulesDir, ...(additionalRulesDirs ?? [])];

    cacheBust += 1;
    const result = await runRules(gherkinData, config, rulesDirs, cacheBust);

    result.warnings.forEach((warning) => {
      logger.warn(warning);
    });

    logger.info(`Lint complete: ${result.errors.length} issues found.`);
    return {
      diagnostics: ruleErrorsToDiagnostics(result.errors, lines),
      warnings: result.warnings,
    };
  } catch (err) {
    const thrownErrors = ruleErrorsFromThrown(err);
    if (thrownErrors) {
      return {
        diagnostics: ruleErrorsToDiagnostics(thrownErrors),
        warnings: [],
      };
    }

    logger.error(
      `GPLint validation errors ${err instanceof Error ? err.message : String(err)}`,
    );
    return emptyResult();
  }
}
