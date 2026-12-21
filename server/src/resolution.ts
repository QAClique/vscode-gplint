import { promises as fsp } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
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

let resolvedPaths: ResolvedPaths = {
  gplintPath: "",
  rulesDir: "",
  gherkin: null,
  messages: null,
};
let libraryResolutionAttempted = false;

/**
 * Walks from a directory toward the filesystem root until a predicate matches
 *
 * @param startDir directory where the upward search begins
 * @param predicate async check called with each candidate directory
 * @returns first directory matching the predicate, or null if none match
 */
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

/**
 * Finds an installed node_modules package directory by walking up from a starting directory
 *
 * @param startDir directory where the upward search begins
 * @param moduleName npm package name to locate in node_modules
 * @returns absolute package directory path, or null when the package is not installed
 */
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
 * directory and then each workspace folder.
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

  const searchDirs = [dirname(documentPath), ...workspaceFolders];

  // eslint-disable-next-line no-restricted-syntax
  for (const dir of searchDirs) {
    try {
      const gplintPath = await findModulePath(dir, "gplint");
      if (gplintPath) {
        const entries = resolveCucumberEntries(gplintPath);

        if (!entries) {
          logger.warn(
            `Found gplint but missing @cucumber dependencies in ${dir}`,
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
      logger.warn(`Failed to load gplint from ${dir}: ${err}`);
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
