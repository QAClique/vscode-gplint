import { promises as fsp } from "node:fs";
import { isAbsolute, join } from "node:path";

import { walkUp } from "./resolution";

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

export async function loadConfig(
  documentDir: string,
  configFileName: string,
): Promise<Record<string, unknown>> {
  if (configCache.has(documentDir)) {
    const cached = configCache.get(documentDir);
    if (cached) return cached;
  }

  let config: Record<string, unknown> = {};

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

export function clearConfigCache(): void {
  configCache.clear();
}
