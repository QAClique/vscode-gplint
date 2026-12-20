import { glob } from "node:fs/promises";
import { posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { getRuleLevel } from "./diagnostics";

import type { RuleError } from "./diagnostics";

export interface RuleModule {
  name: string;
  run: (gherkinData: any, config: any) => RuleError[] | undefined;
  buildRuleErrors?: (error: unknown) => RuleError;
}

export interface RuleRunnerLogger {
  warn: (message: string) => void;
}

export async function runRules(
  gherkinData: Record<string, unknown>,
  configuration: Record<string, unknown>,
  rulesDirs: string[],
  cacheBust: number,
  logger: RuleRunnerLogger,
): Promise<{ errors: RuleError[]; warnings: string[] }> {
  const fileArrays: string[][] = await Promise.all(
    rulesDirs.map(async (rulesDir) => {
      const resolvedDir = resolve(rulesDir);
      const pattern = posix.join(
        resolvedDir.replace(/\\/g, "/"),
        "*.?(c|m)@(j|t)s",
      );
      const exclude = posix.join(
        resolvedDir.replace(/\\/g, "/"),
        "**/*.d.?(c|m)ts",
      );
      const files: string[] = [];
      // eslint-disable-next-line no-restricted-syntax
      for await (const entry of glob(pattern, { exclude: [exclude] })) {
        files.push(entry);
      }
      return files;
    }),
  );

  const allFiles: string[] = [];
  fileArrays.forEach((files) => {
    files.forEach((file) => allFiles.push(file));
  });

  const errors: RuleError[] = [];
  const warnings: string[] = [];

  await Promise.all(
    allFiles.map(async (file) => {
      const fileUrl = pathToFileURL(file).href;
      // Cache buster forces fresh module load - resets module-level state
      const rule = (await import(`${fileUrl}?v=${cacheBust}`)) as RuleModule;

      if (!rule.name || !rule.run) return;

      const ruleConfig = configuration[rule.name];
      const ruleLevel = getRuleLevel(ruleConfig);
      if (ruleLevel === 0) return;

      const subConfig = Array.isArray(ruleConfig) ? ruleConfig[1] : {};

      try {
        const ruleErrors = rule.run(gherkinData, subConfig);
        if (Array.isArray(ruleErrors) && ruleErrors.length > 0) {
          ruleErrors.forEach((err) => {
            const mapped: RuleError = rule.buildRuleErrors
              ? rule.buildRuleErrors(err)
              : err;
            errors.push({ level: ruleLevel, ...mapped });
          });
        }
      } catch (err: any) {
        const warning = `Rule '${rule.name}' threw: ${err?.message ?? err}`;
        warnings.push(warning);
        logger.warn(warning);
      }
    }),
  );

  return { errors, warnings };
}
