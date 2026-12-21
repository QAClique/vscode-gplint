import { glob } from "node:fs/promises";
import { posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { getRuleLevel } from "./config";

import type { RuleError } from "./diagnostics";

export type CacheBust = number;

export interface RuleModule {
  /** Name of the rule, used as the configuration key and diagnostic code */
  name: string;
  /**
   * Runs the rule against parsed Gherkin data
   *
   * @param gherkinData parsed feature data in gplint's shape
   * @param config rule-specific configuration object
   * @returns raw rule errors or mapped RuleError objects
   */
  run: (
    gherkinData: Record<string, unknown>,
    config: Record<string, unknown>,
  ) => RuleError[] | undefined;
  /**
   * Converts a raw rule error into a RuleError with message, rule, and position
   *
   * @param error raw error returned by the rule's run()
   * @returns normalized rule error consumed by diagnostics mapping
   */
  buildRuleErrors?: (error: unknown) => RuleError;
}

/**
 * Discovers and runs all enabled gplint rules against parsed Gherkin data
 *
 * Each rule module is imported with a cache-busting query so module-level
 * state resets between lint runs. Rule crashes are captured as warnings.
 *
 * @param gherkinData parsed feature data in gplint's shape
 * @param configuration rule enablement map keyed by rule name
 * @param rulesDirs directories to discover rule modules from
 * @param cacheBust per-lint-run counter appended to rule import URLs
 * @returns mapped rule errors and warnings for rules that threw
 */
export async function runRules(
  gherkinData: Record<string, unknown>,
  configuration: Record<string, unknown>,
  rulesDirs: string[],
  cacheBust: CacheBust,
): Promise<{ errors: RuleError[]; warnings: string[] }> {
  const fileArrays: string[][] = await Promise.all(
    rulesDirs.map(async (rulesDir) => {
      const resolvedDir = resolve(rulesDir);
      const normalizedDir = resolvedDir.replace(/\\/g, "/");
      const pattern = posix.join(normalizedDir, "*.?(c|m)@(j|t)s");
      const exclude = posix.join(normalizedDir, "**/*.d.?(c|m)ts");
      const files: string[] = [];
      // eslint-disable-next-line no-restricted-syntax
      for await (const entry of glob(pattern, { exclude: [exclude] })) {
        files.push(entry);
      }
      return files;
    }),
  );

  const allFiles: string[] = fileArrays.flat();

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
            const mapped = rule.buildRuleErrors
              ? rule.buildRuleErrors(err)
              : err;
            errors.push({ level: ruleLevel, ...mapped });
          });
        }
      } catch (err) {
        warnings.push(
          `Rule '${rule.name}' threw: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }),
  );

  return { errors, warnings };
}
