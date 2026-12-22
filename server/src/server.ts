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
import { clearConfigCache } from "./config";
import { createLintRuntime, lintFeature } from "./lint-feature";
import { resetResolution } from "./resolution";

import type {
  FullDocumentDiagnosticReport,
  ServerCapabilities,
} from "vscode-languageserver/node";

import type { GplintSettings } from "../../shared/settings";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments<TextDocument>(TextDocument);

let globalSettings: GplintSettings = defaultSettings;

let workspaceFolders: string[] = [];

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

/**
 * Reads the current gplint settings from VS Code workspace configuration
 */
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
    connection.console.info("Document not found in document manager.");
    return emptyDiagnosticResult;
  }

  const uri = URI.parse(document.uri);
  if (uri.scheme !== "file") {
    return emptyDiagnosticResult;
  }

  const result = await lintFeature(
    {
      content: document.getText(),
      documentPath: uri.fsPath,
      settings: globalSettings,
      workspaceFolders,
    },
    createLintRuntime(
      {
        info: (message: string) => connection.console.info(message),
        warn: (message: string) => connection.console.warn(message),
        error: (message: string) => connection.console.error(message),
      },
      (message: string) => connection.window.showWarningMessage(message),
    ),
  );

  return {
    kind: DocumentDiagnosticReportKind.Full,
    items: result.diagnostics,
  };
});

connection.onDidChangeWatchedFiles((_params) => {
  clearConfigCache();
  resetResolution();
  connection.languages.diagnostics.refresh();
});

documents.listen(connection);
connection.listen();
