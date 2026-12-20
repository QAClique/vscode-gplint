import { promises as fsp } from "node:fs";
import { isAbsolute, join } from "node:path";

import { walkUp } from "./resolution";

async function readConfigFile(filePath: string): Promise<any> {
  try {
    const content = await fsp.readFile(filePath, "utf-8");
    const stripped = content
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    return JSON.parse(stripped);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`Failed to parse config file ${filePath}: ${err}`);
    return {};
  }
}

const configCache = new Map<string, any>();

export async function loadConfig(
  documentDir: string,
  configFileName: string,
): Promise<any> {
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

export function clearConfigCache(): void {
  configCache.clear();
}
