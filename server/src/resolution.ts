import { promises as fsp } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import type { GherkinModule, MessagesModule } from "./gherkin";

export interface Logger {
  info: (message: string) => void;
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
        const gherkinPath = await findModulePath(dir, "@cucumber/gherkin");
        const messagesPath = await findModulePath(dir, "@cucumber/messages");

        if (!gherkinPath || !messagesPath) {
          logger.warn(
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

export function getResolvedPaths(): ResolvedPaths | null {
  if (!resolvedPaths.gplintPath) return null;
  return resolvedPaths;
}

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
