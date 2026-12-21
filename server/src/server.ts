import { dirname } from "node:path";

import {
  createConnection,
  DocumentDiagnosticReportKind,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";

import { defaultSettings } from "../../shared/settings";
import { clearConfigCache, loadConfig } from "./config";
import {
  parseErrorsToDiagnostics,
  ruleErrorsToDiagnostics,
} from "./diagnostics";
import { parseGherkinContent } from "./gherkin";
import {
  getResolvedPaths,
  resetResolution,
  resolveGplintLibrary,
} from "./resolution";
import { runRules } from "./rule-runner";

import type {
  FullDocumentDiagnosticReport,
  ServerCapabilities,
} from "vscode-languageserver/node";

import type { GplintSettings } from "../../shared/settings";
import type { GherkinDeps } from "./gherkin";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments<TextDocument>(TextDocument);

let globalSettings: GplintSettings = defaultSettings;

let workspaceFolders: string[] = [];
let cacheBust = 0;

const emptyDiagnosticResult: FullDocumentDiagnosticReport = {
  kind: DocumentDiagnosticReportKind.Full,
  items: [],
};

connection.onInitialize((params) => {
  connection.console.info("GPLint server initializing...");
  connection.console.info(`Node.js runtime: ${process.versions.node}`);
  if (params.workspaceFolders) {
    workspaceFolders = params.workspaceFolders.map(
      (f) => URI.parse(f.uri).fsPath,
    );
    connection.console.info(
      `Workspace folders: ${workspaceFolders.join(", ")}`,
    );
  }

  const capabilities: ServerCapabilities = {
    textDocumentSync: {
      openClose: true,
      change: TextDocumentSyncKind.Incremental,
      save: { includeText: false },
    },
    diagnosticProvider: {
      identifier: "gplint",
      interFileDependencies: false,
      workspaceDiagnostics: false,
    },
  };

  return { capabilities };
});

function updateSettings(): void {
  connection.workspace.getConfiguration("gplint").then((config) => {
    if (config) {
      globalSettings = { ...defaultSettings, ...config };
    }
  });
}

connection.onInitialized(() => {
  connection.console.info("GPLint server initialized. ");
  connection.onDidChangeConfiguration((_params) => {
    updateSettings();
    clearConfigCache();
    connection.languages.diagnostics.refresh();
  });
});

connection.onRequest("gplint/revalidate", () => {
  clearConfigCache();
  resetResolution();
  connection.languages.diagnostics.refresh();
});

connection.languages.diagnostics.on(async (params) => {
  connection.console.info(`Diagnostic request for: ${params.textDocument.uri}`);
  const document = documents.get(params.textDocument.uri);
  if (!document) {
    connection.console.info("Document not found in documente manager.");
    return emptyDiagnosticResult;
  }

  if (!globalSettings.enable) {
    return emptyDiagnosticResult;
  }

  const uri = URI.parse(document.uri);
  if (uri.scheme !== "file") {
    return emptyDiagnosticResult;
  }

  const documentPath = uri.fsPath;
  connection.console.info(`Resolving gplint for: ${documentPath}`);

  const logger = {
    info: (message: string) => connection.console.info(message),
    warn: (message: string) => connection.console.warn(message),
  };

  const resolved = await resolveGplintLibrary(
    documentPath,
    workspaceFolders,
    logger,
    (message: string) => connection.window.showWarningMessage(message),
  );
  if (!resolved) {
    connection.console.warn("GPLint library not resolved. Skipping.");
    return emptyDiagnosticResult;
  }

  const paths = getResolvedPaths();
  if (!paths?.gherkin || !paths?.messages) {
    connection.console.warn("GPLint library not fully resolved. Skipping.");
    return emptyDiagnosticResult;
  }

  try {
    const content = document.getText();
    connection.console.info(`Linting document (${content.length} chars)...`);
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
        kind: DocumentDiagnosticReportKind.Full,
        items: parseErrorsToDiagnostics(parseErrors),
      };
    }

    const file = gherkinData.file as { lines: string[] } | undefined;
    const hasEmptyFile =
      !file || file.lines.every((l: string) => l.trim() === "");

    if (!gherkinData.feature && hasEmptyFile) {
      return emptyDiagnosticResult;
    }

    const documentDir = dirname(documentPath);
    const configFileName = globalSettings.configFile || ".gplintrc";
    const config = await loadConfig(documentDir, configFileName);
    const additionalRulesDirs =
      globalSettings.rulesdir.length > 0 ? globalSettings.rulesdir : undefined;

    const rulesDirs = [paths.rulesDir, ...(additionalRulesDirs ?? [])];

    cacheBust += 1;
    const result = await runRules(
      gherkinData,
      config,
      rulesDirs,
      cacheBust,
      logger,
    );

    connection.console.info(
      `Lint complete: ${result.errors.length} issues found.`,
    );
    return {
      kind: DocumentDiagnosticReportKind.Full,
      items: ruleErrorsToDiagnostics(result.errors),
    };
  } catch (err) {
    if (
      err &&
      typeof (err as { getErrors?: unknown }).getErrors === "function"
    ) {
      const errors = (
        err as {
          getErrors: () => Record<string, unknown>[];
        }
      ).getErrors();
      return {
        kind: DocumentDiagnosticReportKind.Full,
        items: ruleErrorsToDiagnostics(errors),
      };
    }

    connection.console.error(
      `GPLint validation errors ${err instanceof Error ? err.message : String(err)}`,
    );
    return emptyDiagnosticResult;
  }
});

connection.onDidChangeWatchedFiles((_params) => {
  clearConfigCache();
  resetResolution();
  connection.languages.diagnostics.refresh();
});

documents.listen(connection);
connection.listen();
