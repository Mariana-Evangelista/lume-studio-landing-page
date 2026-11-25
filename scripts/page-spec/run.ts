import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { PageSpecGeneratorError } from "./errors";
import { collectPrototypePackage, readRulesFile } from "./inputs";
import type { PageSpecGeneratorOptions } from "./options";
import { parseGeneratorResponse, serializePageSpec } from "./output";
import { buildPageSpecPrompt } from "./prompt";

export type PageSpecGenerationRequest = (prompt: string) => Promise<string>;

export type PageSpecGenerationOptions = PageSpecGeneratorOptions & {
  requestSpec: PageSpecGenerationRequest;
  cwd?: string;
};

export type PageSpecGenerationResult = {
  outputPath: string;
  json: string;
  warnings: string[];
  written: boolean;
};

export async function runPageSpecGeneration(
  options: PageSpecGenerationOptions,
): Promise<PageSpecGenerationResult> {
  const cwd = options.cwd ?? process.cwd();
  const prototypeRoot = resolve(cwd, options.prototypeRoot);
  const rulesPath = resolve(cwd, options.rulesPath);
  const outputPath = resolve(cwd, options.outputPath);
  const outputLabel = relative(cwd, outputPath).replaceAll("\\", "/");

  const rules = readRulesFile(rulesPath);
  const warnings: string[] = [];

  if (existsSync(outputPath)) {
    if (!options.force && !options.dryRun) {
      throw new PageSpecGeneratorError(
        "output_exists",
        `${outputLabel} already exists. Re-run with --force to overwrite it.`,
      );
    }
    if (!options.force) {
      warnings.push(`${outputLabel} already exists; --dry-run does not overwrite it.`);
    }
  }

  const prototype = await collectPrototypePackage(prototypeRoot);
  warnings.push(...prototype.warnings);

  const prompt = buildPageSpecPrompt({ rules, prototype });
  const response = await options.requestSpec(prompt);
  const parsed = parseGeneratorResponse(response);

  if (parsed.kind === "missing") {
    throw new PageSpecGeneratorError(
      "missing_fields",
      "rules.md is missing required information. Add these facts to rules.md and re-run.",
      parsed.fields,
    );
  }

  const json = serializePageSpec(parsed.data);

  if (options.dryRun) {
    return { outputPath, json, warnings, written: false };
  }

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, json, "utf8");

  return { outputPath, json, warnings, written: true };
}
