import { promises as fsp } from "node:fs";
import { glob } from "node:fs/promises";
import { dirname, isAbsolute, join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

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
import {
  getRuleLevel,
  parseErrorsToDiagnostics,
  ruleErrorsToDiagnostics,
} from "./diagnostics";
import { parseGherkinContent } from "./gherkin";

import type {
  FullDocumentDiagnosticReport,
  ServerCapabilities,
} from "vscode-languageserver/node";

import type { GplintSettings } from "../../shared/settings";
import type { RuleError } from "./diagnostics";
import type { GherkinModule, MessagesModule } from "./gherkin";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments<TextDocument>(TextDocument);

let globalSettings: GplintSettings = defaultSettings;

interface RuleModule {
  name: string;
  run: (gherkinData: any, config: any) => RuleError[] | undefined;
  buildRuleErrors?: (error: unknown) => RuleError;
}

interface ResolvedPaths {
  gplintPath: string;
  rulesDir: string;
  gherkin: GherkinModule | null;
  messages: MessagesModule | null;
}

let resolvedPaths: ResolvedPaths = {
  gplintPath: "",
  rulesDir: "",
  gherkin: null,
  messages: null,
};
let libraryResolutionAttempted = false;
let workspaceFolders: string[] = [];
let lintCounter = 0;

const configCache = new Map<string, any>();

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
    configCache.clear();
    connection.languages.diagnostics.refresh();
  });
});

connection.onRequest("gplint/revalidate", () => {
  configCache.clear();
  connection.languages.diagnostics.refresh();
});

async function walkUp(
  startDir: string,
  predicate: (dir: string) => Promise<boolean>,
): Promise<string | null> {
  let dir = startDir;
  while (true) {
    if (await predicate(dir)) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

async function findModulePath(
  startDir: string,
  moduleName: string,
): Promise<string | null> {
  const found = await walkUp(startDir, async (dir) => {
    try {
      await fsp.access(join(dir, "node_modules", moduleName));
      return true;
    } catch {
      return false;
    }
  });
  return found ? join(found, "node_modules", moduleName) : null;
}

async function resolveGplintLibrary(documentPath: string): Promise<boolean> {
  if (resolvedPaths.gplintPath) {
    return true;
  }

  const searchDirs = [dirname(documentPath), ...workspaceFolders];

  // eslint-disable-next-line no-restricted-syntax
  for (const dir of searchDirs) {
    try {
      const gplintPath = await findModulePath(dir, "gplint");
      if (gplintPath) {
        const gherkinPath = await findModulePath(dir, "@cucumber/gherkin");
        const messagesPath = await findModulePath(dir, "@cucumber/messages");

        if (!gherkinPath || !messagesPath) {
          connection.console.warn(
            `Found gplint but missing @cucumber dependencies in ${dir}`,
          );
        } else {
          const gherkinUrl = pathToFileURL(
            join(gherkinPath, "dist", "src", "index.js"),
          ).href;
          const messagesUrl = pathToFileURL(
            join(messagesPath, "dist", "cjs", "src", "index.js"),
          ).href;

          const gherkin = (await import(gherkinUrl)) as GherkinModule;
          const messages = (await import(messagesUrl)) as MessagesModule;

          const rulesDir = join(gplintPath, "build", "rules");
          resolvedPaths = {
            gplintPath,
            rulesDir,
            gherkin,
            messages,
          };
          connection.console.info(
            `GPLint library resolved from: ${gplintPath}`,
          );
          connection.console.info(`Rules directory: ${rulesDir}`);
          return true;
        }
      }
    } catch (err) {
      connection.console.warn(`Failed to load gplint from ${dir}: ${err}`);
    }
  }

  if (!libraryResolutionAttempted) {
    libraryResolutionAttempted = true;
    connection.window.showWarningMessage(
      "GPLint: Could not find gplint in your workspace. Install it with: npm install gplint",
    );
  }
  return false;
}

// Our own rule runner that importe rules fresh each time to avoid stale module-level state
async function runRules(
  gherkinData: any,
  configuration: any,
  additionalRulesDirs: string[] | undefined,
  cacheBuster: number,
): Promise<any[]> {
  const rulesDirs = [resolvedPaths.rulesDir];
  if (additionalRulesDirs) {
    rulesDirs.push(...additionalRulesDirs);
  }

  const filesByDir = await Promise.all(
    rulesDirs.map(async (rulesDir) => {
      const resolvedDir = resolve(rulesDir);
      const pattern = posix.join(
        resolvedDir.replace(/\\/g, "/"),
        "*.?(c|m)@(j|t)s",
      );
      const result: string[] = [];
      // eslint-disable-next-line no-restricted-syntax
      for await (const entry of glob(pattern, {
        exclude: [
          posix.join(resolvedDir.replace(/\\/g, "/"), "**/*.d.?(c|m)ts"),
        ],
      })) {
        result.push(entry);
      }
      return result;
    }),
  );

  const allFiles = filesByDir.flat();

  const results = await Promise.all(
    allFiles.map(async (file) => {
      const fileUrl = pathToFileURL(file).href;
      // Cache buster forces fresh module load - resets module-level state
      const rule = (await import(`${fileUrl}?v=${cacheBuster}`)) as RuleModule;

      if (!rule.name || !rule.run) return [];

      const ruleConfig = configuration[rule.name];
      const ruleLevel = getRuleLevel(ruleConfig);
      if (ruleLevel === 0) return [];

      const subConfig = Array.isArray(ruleConfig) ? ruleConfig[1] : {};

      try {
        const ruleErrors = rule.run(gherkinData, subConfig);
        if (Array.isArray(ruleErrors) && ruleErrors.length > 0) {
          return ruleErrors.map((err) => {
            const mapped: RuleError = rule.buildRuleErrors
              ? rule.buildRuleErrors(err)
              : err;
            return { level: ruleLevel, ...mapped };
          });
        }
      } catch (err: any) {
        connection.console.warn(
          `Rule '${rule.name}' threw: ${err?.message ?? err}`,
        );
      }

      return [];
    }),
  );

  return results.flat();
}

async function readConfigFile(filePath: string): Promise<any> {
  try {
    const content = await fsp.readFile(filePath, "utf-8");
    const stripped = content
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    return JSON.parse(stripped);
  } catch (err) {
    connection.console.warn(`Failed to parse config file ${filePath}: ${err}`);
    return {};
  }
}

async function loadConfig(documentDir: string): Promise<any> {
  const configFileName = globalSettings.configFile || ".gplintrc";

  if (configCache.has(documentDir)) {
    return configCache.get(documentDir);
  }

  let config: any = {};

  if (isAbsolute(configFileName)) {
    config = await readConfigFile(configFileName);
  } else {
    const found = await walkUp(documentDir, async (dir) => {
      try {
        await fsp.access(join(dir, configFileName));
        return true;
      } catch {
        return false;
      }
    });
    if (found) {
      config = await readConfigFile(join(found, configFileName));
    }
  }

  configCache.set(documentDir, config);
  return config;
}

const emptyDiagnosticResult: FullDocumentDiagnosticReport = {
  kind: DocumentDiagnosticReportKind.Full,
  items: [],
};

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
  const resolved = await resolveGplintLibrary(documentPath);
  if (!resolved) {
    connection.console.warn("GPLint library not resolved. Skipping.");
    return emptyDiagnosticResult;
  }

  try {
    const content = document.getText();
    connection.console.info(`Linting document (${content.length} chars)...`);
    const gherkinDeps = {
      gherkin: resolvedPaths.gherkin as GherkinModule,
      messages: resolvedPaths.messages as MessagesModule,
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

    const hasEmptyFile =
      !gherkinData.file ||
      gherkinData.file.lines.every((l: string) => l.trim() === "");

    if (!gherkinData.feature && hasEmptyFile) {
      return emptyDiagnosticResult;
    }

    const documentDir = dirname(documentPath);
    const config = await loadConfig(documentDir);
    const additionalRulesDirs =
      globalSettings.rulesdir.length > 0 ? globalSettings.rulesdir : undefined;

    lintCounter += 1;
    const errors = await runRules(
      gherkinData,
      config,
      additionalRulesDirs,
      lintCounter,
    );

    connection.console.info(`Lint complete: ${errors.length} issues found.`);
    return {
      kind: DocumentDiagnosticReportKind.Full,
      items: ruleErrorsToDiagnostics(errors),
    };
  } catch (err: any) {
    if (err && typeof err.getErrors === "function") {
      const errors = err.getErrors();
      return {
        kind: DocumentDiagnosticReportKind.Full,
        items: ruleErrorsToDiagnostics(errors),
      };
    }

    connection.console.error(`GPLint validation errors ${err?.message ?? err}`);
    return emptyDiagnosticResult;
  }
});

connection.onDidChangeWatchedFiles((_params) => {
  configCache.clear();
  resolvedPaths = {
    gplintPath: "",
    rulesDir: "",
    gherkin: null,
    messages: null,
  };
  libraryResolutionAttempted = false;
  connection.languages.diagnostics.refresh();
});

documents.listen(connection);
connection.listen();
