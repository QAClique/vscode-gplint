import { promises as fsp } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import type { GherkinModule, MessagesModule } from "./gherkin";

export interface Logger {
  /** Logs an informational message */
  info: (message: string) => void;
  /** Logs a warning message */
  warn: (message: string) => void;
}

export interface ResolvedPaths {
  gplintPath: string;
  rulesDir: string;
  gherkin: GherkinModule | null;
  messages: MessagesModule | null;
}

interface SearchRoot {
  /** Directory where the upward search begins */
  startDir: string;
  /** Boundary directory the upward search may not leave */
  stopDir: string;
}

let resolvedPaths: ResolvedPaths = {
  gplintPath: "",
  rulesDir: "",
  gherkin: null,
  messages: null,
};
let libraryResolutionAttempted = false;

/**
 * Checks whether a path is inside a directory or equal to it
 *
 * @param childPath path to test
 * @param parentDir directory that may contain the path
 * @returns true when childPath is inside parentDir or equal to it
 */
export function isWithinDir(childPath: string, parentDir: string): boolean {
  const rel = relative(resolve(parentDir), resolve(childPath));
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
  );
}

/**
 * Finds the deepest workspace folder containing a document
 *
 * @param documentPath path of the document being linted
 * @param workspaceFolders workspace folder paths opened in VS Code
 * @returns deepest containing workspace folder, or null when none contains the document
 */
export function findWorkspaceFolder(
  documentPath: string,
  workspaceFolders: string[],
): string | null {
  const resolvedDocument = resolve(documentPath);
  const matches = workspaceFolders
    .map((folder) => resolve(folder))
    .filter((folder) => isWithinDir(resolvedDocument, folder))
    .sort((a, b) => b.length - a.length);
  return matches[0] ?? null;
}

/**
 * Resolves the boundary directory for document-scoped searches
 *
 * Uses the deepest workspace folder containing the document, or falls back to
 * the document's directory when no workspace folder contains it.
 *
 * @param documentPath path of the document being linted
 * @param workspaceFolders workspace folder paths opened in VS Code
 * @returns boundary directory requiring no upward search beyond it
 */
export function resolveDocumentBoundary(
  documentPath: string,
  workspaceFolders: string[],
): string {
  const documentDir = dirname(resolve(documentPath));
  return findWorkspaceFolder(documentPath, workspaceFolders) ?? documentDir;
}

/**
 * Walks from a directory toward the filesystem root until a predicate matches
 *
 * @param startDir directory where the upward search begins
 * @param predicate async check called with each candidate directory
 * @param stopDir optional boundary directory; traversal stops after checking it
 * @returns first directory matching the predicate, or null if none match
 */
async function walkUp(
  startDir: string,
  predicate: (dir: string) => Promise<boolean>,
  stopDir?: string,
): Promise<string | null> {
  const start = resolve(startDir);
  const stop = stopDir === undefined ? null : resolve(stopDir);
  if (stop !== null && !isWithinDir(start, stop)) return null;

  let dir = start;
  while (true) {
    if (await predicate(dir)) return dir;
    if (stop !== null && dir === stop) break;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Finds an installed node_modules package directory by walking up from a starting directory
 *
 * @param startDir directory where the upward search begins
 * @param moduleName npm package name to locate in node_modules
 * @param stopDir boundary directory the upward search may not leave
 * @returns absolute package directory path, or null when the package is not installed
 */
async function findModulePath(
  startDir: string,
  moduleName: string,
  stopDir: string,
): Promise<string | null> {
  const found = await walkUp(
    startDir,
    async (dir) => {
      try {
        await fsp.access(join(dir, "node_modules", moduleName));
        return true;
      } catch {
        return false;
      }
    },
    stopDir,
  );
  return found ? join(found, "node_modules", moduleName) : null;
}

/**
 * Resolves @cucumber/gherkin and @cucumber/messages entry points from gplint's package
 *
 * @param gplintPath absolute directory of the installed gplint package
 * @returns absolute entry file paths, or null when Cucumber dependencies are missing
 */
function resolveCucumberEntries(
  gplintPath: string,
): { gherkinEntry: string; messagesEntry: string } | null {
  try {
    const requireFromGplint = createRequire(join(gplintPath, "package.json"));
    return {
      gherkinEntry: requireFromGplint.resolve("@cucumber/gherkin"),
      messagesEntry: requireFromGplint.resolve("@cucumber/messages"),
    };
  } catch {
    return null;
  }
}

/**
 * Resolves gplint and its Cucumber dependencies from the user's workspace and loads them
 *
 * Resolution is cached for the server lifetime; the search covers the document
 * directory and then each workspace folder, and never walks above the
 * containing workspace folder (or the document directory when no workspace
 * folder contains it).
 *
 * @param documentPath path of the feature file being linted
 * @param workspaceFolders workspace folder paths opened in VS Code
 * @param logger logger for resolution progress and failures
 * @param showWarning optional callback to show a user-facing missing-gplint warning
 * @returns true when gplint and its dependencies are resolved and loaded
 */
export async function resolveGplintLibrary(
  documentPath: string,
  workspaceFolders: string[],
  logger: Logger,
  showWarning?: (message: string) => void,
): Promise<boolean> {
  if (resolvedPaths.gplintPath) {
    return true;
  }

  const documentDir = dirname(resolve(documentPath));
  const documentBoundary = resolveDocumentBoundary(
    documentPath,
    workspaceFolders,
  );
  const searchRoots: SearchRoot[] = [
    { startDir: documentDir, stopDir: documentBoundary },
    ...workspaceFolders.map((folder) => ({
      startDir: resolve(folder),
      stopDir: resolve(folder),
    })),
  ];

  // eslint-disable-next-line no-restricted-syntax
  for (const { startDir, stopDir } of searchRoots) {
    try {
      const gplintPath = await findModulePath(startDir, "gplint", stopDir);
      if (gplintPath) {
        const entries = resolveCucumberEntries(gplintPath);

        if (!entries) {
          logger.warn(
            `Found gplint but missing @cucumber dependencies in ${startDir}`,
          );
        } else {
          const gherkinUrl = pathToFileURL(entries.gherkinEntry).href;
          const messagesUrl = pathToFileURL(entries.messagesEntry).href;

          const gherkin = (await import(gherkinUrl)) as GherkinModule;
          const messages = (await import(messagesUrl)) as MessagesModule;

          const rulesDir = join(gplintPath, "build", "rules");
          resolvedPaths = {
            gplintPath,
            rulesDir,
            gherkin,
            messages,
          };
          logger.info(`GPLint library resolved from: ${gplintPath}`);
          logger.info(`Rules directory: ${rulesDir}`);
          return true;
        }
      }
    } catch (err) {
      logger.warn(`Failed to load gplint from ${startDir}: ${err}`);
    }
  }

  if (!libraryResolutionAttempted) {
    libraryResolutionAttempted = true;
    showWarning?.(
      "GPLint: Could not find gplint in your workspace. Install it with: npm install gplint",
    );
  }
  return false;
}

/**
 * Gets the cached gplint paths and loaded Cucumber modules
 *
 * @returns resolved paths and modules, or null when gplint has not been resolved
 */
export function getResolvedPaths(): ResolvedPaths | null {
  if (!resolvedPaths.gplintPath) return null;
  return resolvedPaths;
}

/**
 * Clears cached gplint resolution state so the next lint resolves again
 */
export function resetResolution(): void {
  resolvedPaths = {
    gplintPath: "",
    rulesDir: "",
    gherkin: null,
    messages: null,
  };
  libraryResolutionAttempted = false;
}

export { walkUp };
