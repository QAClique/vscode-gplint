import { promises as fsp } from "node:fs";
import { isAbsolute, resolve } from "node:path";

import { isWithinDir, walkUp } from "./resolution";

/**
 * Gets the numeric gplint rule level from a configuration entry
 *
 * @param ruleConfig rule configuration ("off", "warn", "error", number, or [level, options])
 * @returns numeric level where 0 is off, 1 is warn, and 2 is error
 */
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

/**
 * Reads and parses a gplint configuration file, stripping comments
 *
 * @param filePath absolute path to the configuration file
 * @returns parsed rule configuration map, or an empty object on failure
 */
async function readConfigFile(
  filePath: string,
): Promise<Record<string, unknown>> {
  try {
    const content = await fsp.readFile(filePath, "utf-8");
    const stripped = content
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    return (JSON.parse(stripped) ?? {}) as Record<string, unknown>;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`Failed to parse config file ${filePath}: ${err}`);
    return {};
  }
}

const configCache = new Map<string, Record<string, unknown>>();

/**
 * Loads the gplint configuration for a document directory, using the cache when available
 *
 * @param documentDir directory containing the feature file
 * @param configFileName absolute path or file name to search for upward
 * @param boundaryDir directory the upward search may not leave
 * @returns rule configuration map keyed by rule name
 */
export async function loadConfig(
  documentDir: string,
  configFileName: string,
  boundaryDir: string,
): Promise<Record<string, unknown>> {
  const boundary = resolve(boundaryDir);
  const cacheKey = `${boundary}\0${resolve(documentDir)}`;
  if (configCache.has(cacheKey)) {
    const cached = configCache.get(cacheKey);
    if (cached) return cached;
  }

  let config: Record<string, unknown> = {};

  if (isAbsolute(configFileName)) {
    config = await readConfigFile(configFileName);
  } else {
    const found = await walkUp(
      documentDir,
      async (dir) => {
        const candidate = resolve(dir, configFileName);
        if (!isWithinDir(candidate, boundary)) return false;
        try {
          await fsp.access(candidate);
          return true;
        } catch {
          return false;
        }
      },
      boundary,
    );
    if (found) {
      config = await readConfigFile(resolve(found, configFileName));
    }
  }

  configCache.set(cacheKey, config);
  return config;
}

/**
 * Clears all cached gplint configurations
 */
export function clearConfigCache(): void {
  configCache.clear();
}
