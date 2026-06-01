import { promises as fsp } from 'node:fs';
import {
  dirname,
  isAbsolute,
  join,
  posix,
  resolve,
} from 'node:path';
import { pathToFileURL } from 'node:url';

import { glob } from 'glob';
import {
  createConnection,
  DiagnosticSeverity,
  DocumentDiagnosticReportKind,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { URI } from 'vscode-uri';

import { defaultSettings } from '../../shared/settings';

import type {
  Diagnostic,
  FullDocumentDiagnosticReport,
  ServerCapabilities,
} from 'vscode-languageserver/node';

import type { GplintSettings } from '../../shared/settings';

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments<TextDocument>(TextDocument);

let globalSettings: GplintSettings = defaultSettings;

interface GherkinModule {
  generateMessages: (data: string, uri: string, mediaType: any, options: any) => any[];
}

interface MessagesModule {
  SourceMediaType: { TEXT_X_CUCUMBER_GHERKIN_PLAIN: string };
  IdGenerator: { incrementing: () => () => string };
}

interface RuleError {
  message: string;
  line?: number;
  column?: number;
  rule?: string;
  [key: string]: unknown;
}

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
  gplintPath: '',
  rulesDir: '',
  gherkin: null,
  messages: null,
};
let libraryResolutionAttempted = false;
let workspaceFolders: string[] = [];
let lintCounter = 0;

const configCache = new Map<string, any>();

connection.onInitialize((params) => {
  connection.console.info('GPLint server initializing...');
  if (params.workspaceFolders) {
    workspaceFolders = params.workspaceFolders.map((f) => URI.parse(f.uri).fsPath);
    connection.console.info(`Workspace folders: ${workspaceFolders.join(', ')}`);
  }

  const capabilities: ServerCapabilities = {
    textDocumentSync: {
      openClose: true,
      change: TextDocumentSyncKind.Incremental,
      save: { includeText: false },
    },
    diagnosticProvider: {
      identifier: 'gplint',
      interFileDependencies: false,
      workspaceDiagnostics: false,
    },
  };

  return { capabilities };
});

function updateSettings(): void {
  connection.workspace.getConfiguration('gplint').then((config) => {
    if (config) {
      globalSettings = { ...defaultSettings, ...config };
    }
  });
}

connection.onInitialized(() => {
  connection.console.info('GPLint server initialized. ');
  connection.onDidChangeConfiguration((_params) => {
    updateSettings();
    configCache.clear();
    connection.languages.diagnostics.refresh();
  });
});

connection.onRequest('gplint/revalidate', () => {
  configCache.clear();
  connection.languages.diagnostics.refresh();
});

async function findModulePath(startDir: string, moduleName: string): Promise<string | null> {
  let dir = startDir;
  while (true) {
    const candidate = join(dir, 'node_modules', moduleName);
    try {
      await fsp.access(candidate);
      return candidate;
    } catch {
      // not found, continue searching up
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

async function resolveGplintLibrary(documentPath: string): Promise<boolean> {
  if (resolvedPaths.gplintPath) {
    return true;
  }

  const searchDirs = [dirname(documentPath), ...workspaceFolders];

  // eslint-disable-next-line no-restricted-syntax
  for (const dir of searchDirs) {
    try {
      const gplintPath = await findModulePath(dir, 'gplint');
      if (gplintPath) {
        const gherkinPath = await findModulePath(dir, '@cucumber/gherkin');
        const messagesPath = await findModulePath(dir, '@cucumber/messages');

        if (!gherkinPath || !messagesPath) {
          connection.console.warn(`Found gplint but missing @cucumber dependencies in ${dir}`);
        } else {
          const gherkinUrl = pathToFileURL(join(gherkinPath, 'dist', 'src', 'index.js')).href;
          const messagesUrl = pathToFileURL(join(messagesPath, 'dist', 'cjs', 'src', 'index.js')).href;

          const gherkin = await import(gherkinUrl) as GherkinModule;
          const messages = await import(messagesUrl) as MessagesModule;

          const rulesDir = join(gplintPath, 'build', 'rules');
          resolvedPaths = {
            gplintPath,
            rulesDir,
            gherkin,
            messages,
          };
          connection.console.info(`GPLint library resolved from: ${gplintPath}`);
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
      'GPLint: Could not find gplint in your workspace. Install it with: npm install gplint',
    );
  }
  return false;
}

function getRuleLevel(ruleConfig: any): number {
  const level = Array.isArray(ruleConfig) ? ruleConfig[0] : ruleConfig;
  if (level === null) return 0;

  if (typeof level === 'number') return level;

  const levelStr = String(level).toLowerCase();
  switch (levelStr) {
    case 'off': return 0;
    case 'warn': return 1;
    case 'error':
    case 'on': return 2;
    default: {
      const num = Number(level);
      return Number.isNaN(num) ? 0 : num;
    }
  }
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

  const filesByDir = await Promise.all(rulesDirs.map(async (rulesDir) => {
    const resolvedDir = resolve(rulesDir);
    const pattern = posix.join(resolvedDir.replace(/\\/g, '/'), '*.?(c|m)@(j|t)s');
    return glob(pattern, {
      ignore: posix.join(resolvedDir.replace(/\\/g, '/'), '**/*.d.?(c|m)ts'),
    });
  }));

  const allFiles = filesByDir.flat();

  const results = await Promise.all(allFiles.map(async (file) => {
    const fileUrl = pathToFileURL(file).href;
    // Cache buster forces fresh module load - resets module-level state
    const rule = await import(`${fileUrl}?v=${cacheBuster}`) as RuleModule;

    if (!rule.name || !rule.run) return [];

    const ruleConfig = configuration[rule.name];
    const ruleLevel = getRuleLevel(ruleConfig);
    if (ruleLevel === 0) return [];

    const subConfig = Array.isArray(ruleConfig) ? ruleConfig[1] : {};

    try {
      const ruleErrors = rule.run(gherkinData, subConfig);
      if (Array.isArray(ruleErrors) && ruleErrors.length > 0) {
        return ruleErrors.map((err) => {
          const mapped: RuleError = rule.buildRuleErrors ? rule.buildRuleErrors(err) : err;
          return { level: ruleLevel, ...mapped };
        });
      }
    } catch (err: any) {
      connection.console.warn(`Rule "${rule.name}" threw: ${err?.message ?? err}`);
    }

    return [];
  }));

  return results.flat();
}

async function readConfigFile(filePath: string): Promise<any> {
  try {
    const content = await fsp.readFile(filePath, 'utf-8');
    const stripped = content
      .replace(/\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    return JSON.parse(stripped);
  } catch (err) {
    connection.console.warn(`Failed to parse config file ${filePath}: ${err}`);
    return {};
  }
}

async function loadConfig(documentDir: string): Promise<any> {
  const configFileName = globalSettings.configFile || '.gplintrc';

  if (configCache.has(documentDir)) {
    return configCache.get(documentDir);
  }

  let config: any = {};

  if (isAbsolute(configFileName)) {
    config = await readConfigFile(configFileName);
  } else {
    let dir = documentDir;
    while (true) {
      const candidate = join(dir, configFileName);
      try {
        await fsp.access(candidate);
        config = await readConfigFile(candidate);
        break;
      } catch {
        // not found, continue searching up
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  configCache.set(documentDir, config);
  return config;
}

function parseGherkinContent(content: string, uri: string): { gherkinData: any; parseErrors: any[] } {
  const { gherkin, messages } = resolvedPaths;
  if (!gherkin || !messages) {
    return { gherkinData: { feature: undefined, pickles: [], file: undefined }, parseErrors: [] };
  }

  const envelopes = gherkin.generateMessages(
    content,
    uri,
    messages.SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
    {
      includeGherkinDocument: true,
      includePickles: true,
      includeSource: true,
      newId: messages.IdGenerator.incrementing(),
    },
  );

  let feature: any;
  const pickles: any[] = [];
  const parseErrors: any[] = [];

  envelopes.forEach((envelope) => {
    if (envelope.parseError) {
      parseErrors.push(envelope.parseError);
    }
    if (envelope.gherkinDocument?.feature) {
      feature = envelope.gherkinDocument.feature;
    }
    if (envelope.pickle) {
      pickles.push(envelope.pickle);
    }
  });

  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const file = {
    relativePath: uri,
    lines: content.split(eol),
    EOL: eol,
  };

  return { gherkinData: { feature, pickles, file }, parseErrors };
}

function parseErrorsToDiagnostics(parseErrors: any[]): Diagnostic[] {
  return parseErrors.map((error) => {
    const line = error.source?.location?.line ?? 1;
    const column = error.source?.location?.column ?? 0;
    const message = error.message ?? 'Gherkin parse error';

    return {
      severity: DiagnosticSeverity.Error,
      range: {
        start: { line: Math.max(0, line - 1), character: Math.max(0, column - 1) },
        end: { line: Math.max(0, line - 1), character: Number.MAX_SAFE_INTEGER },
      },
      message,
      source: 'gplint',
      code: 'parse-error',
    };
  });
}

function ruleErrorsToDiagnostics(errors: any[]): Diagnostic[] {
  return errors.map((error) => {
    const line = Math.max(0, (error.line ?? 1) - 1);
    const column = Math.max(0, (error.column ?? 1) - 1);
    const severity = error.level === 1 ? DiagnosticSeverity.Warning : DiagnosticSeverity.Error;

    return {
      severity,
      range: {
        start: { line, character: column },
        end: { line, character: Number.MAX_SAFE_INTEGER },
      },
      message: error.message,
      source: 'gplint',
      code: error.rule,
    };
  });
}

const emptyDiagnosticResult: FullDocumentDiagnosticReport = {
  kind: DocumentDiagnosticReportKind.Full,
  items: [],
};

connection.languages.diagnostics.on(async (params) => {
  connection.console.info(`Diagnostic request for: ${params.textDocument.uri}`);
  const document = documents.get(params.textDocument.uri);
  if (!document) {
    connection.console.info('Document not found in documente manager.');
    return emptyDiagnosticResult;
  }

  if (!globalSettings.enable) {
    return emptyDiagnosticResult;
  }

  const uri = URI.parse(document.uri);
  if (uri.scheme !== 'file') {
    return emptyDiagnosticResult;
  }

  const documentPath = uri.fsPath;
  connection.console.info(`Resolving gplint for: ${documentPath}`);
  const resolved = await resolveGplintLibrary(documentPath);
  if (!resolved) {
    connection.console.warn('GPLint library not resolved. Skipping.');
    return emptyDiagnosticResult;
  }

  try {
    const content = document.getText();
    connection.console.info(`Linting document (${content.length} chars)...`);
    const { gherkinData, parseErrors } = parseGherkinContent(content, documentPath);

    if (parseErrors.length > 0) {
      return {
        kind: DocumentDiagnosticReportKind.Full,
        items: parseErrorsToDiagnostics(parseErrors),
      };
    }

    const hasEmptyFile = !gherkinData.file || gherkinData.file.lines.every((l: string) => l.trim() === '');

    if (!gherkinData.feature && hasEmptyFile) {
      return emptyDiagnosticResult;
    }

    const documentDir = dirname(documentPath);
    const config = await loadConfig(documentDir);
    const additionalRulesDirs = globalSettings.rulesdir.length > 0
      ? globalSettings.rulesdir
      : undefined;

    lintCounter += 1;
    const errors = await runRules(gherkinData, config, additionalRulesDirs, lintCounter);

    connection.console.info(`Lint complete: ${errors.length} issues found.`);
    return {
      kind: DocumentDiagnosticReportKind.Full,
      items: ruleErrorsToDiagnostics(errors),
    };
  } catch (err: any) {
    if (err && typeof err.getErrors === 'function') {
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
    gplintPath: '',
    rulesDir: '',
    gherkin: null,
    messages: null,
  };
  libraryResolutionAttempted = false;
  connection.languages.diagnostics.refresh();
});

documents.listen(connection);
connection.listen();
