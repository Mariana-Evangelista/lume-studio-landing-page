import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { localizeRemoteFonts, type FontFetch } from "../design/remote-fonts";
import { validateSpecContent } from "../../src/engine/validators/spec-content";
import { applyBehaviorRecipes } from "./behaviors";
import { PageSpecGeneratorError } from "./errors";
import { collectPrototypePackage, readRulesFile } from "./inputs";
import type { PageSpecGeneratorOptions } from "./options";
import { parseGeneratorResponse, serializePageSpec, validateGeneratedPageSpec } from "./output";
import { applyRulesFacts, parseRulesFacts, type RulesEnv } from "./facts";
import { buildPageSpecPrompt } from "./prompt";
import { completeGeneratedPageSpec } from "./reconcile";
import { missingRequiredFacts } from "./required";
import { parseRulesNotFound, parseRulesSections } from "./rules";

export type PageSpecGenerationRequest = (prompt: string) => Promise<string>;

export type PageSpecGenerationOptions = PageSpecGeneratorOptions & {
  requestSpec: PageSpecGenerationRequest;
  cwd?: string;
  env?: RulesEnv;
  fetchImpl?: FontFetch;
  confirmOverwrite?: (outputLabel: string) => Promise<boolean> | boolean;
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
    const confirmed = options.confirmOverwrite
      ? await options.confirmOverwrite(outputLabel)
      : false;
    if (!confirmed) {
      throw new PageSpecGeneratorError(
        "output_exists",
        `${outputLabel} already exists and was not overwritten.`,
      );
    }
  }

  const prototype = await collectPrototypePackage(prototypeRoot);
  warnings.push(...prototype.warnings);

  if (prototype.fontErrors.length > 0) {
    throw new PageSpecGeneratorError(
      "font_evidence_missing",
      "The prototype font evidence is incomplete. Fix the prototype before generating a PageSpec.",
      prototype.fontErrors.map((error) => `${error.path}: ${error.message} (${error.code})`),
    );
  }

  const localizedFonts = await localizeRemoteFonts({
    root: cwd,
    fonts: prototype.fonts,
    fetchImpl: options.fetchImpl,
  });
  if (localizedFonts.errors.length > 0) {
    throw new PageSpecGeneratorError(
      "font_download_failed",
      "Remote fonts could not be installed locally. Fix the font source before generating a PageSpec.",
      localizedFonts.errors.map((error) => `${error.path}: ${error.message} (${error.code})`),
    );
  }
  prototype.fonts = localizedFonts.fonts;
  if (localizedFonts.files.length > 0) {
    warnings.push(
      `Installed ${localizedFonts.files.length} remote font file(s) under public/fonts.`,
    );
  }

  const factsEnv = options.env ?? process.env;
  const missingFacts = missingRequiredFacts(rules, prototype, factsEnv);
  if (missingFacts.length > 0) {
    throw new PageSpecGeneratorError(
      "missing_fields",
      "rules.md is missing required information. Add these facts to rules.md and re-run.",
      missingFacts,
    );
  }

  const ruleFacts = parseRulesFacts(rules, factsEnv);
  const prompt = buildPageSpecPrompt({
    rules,
    prototype,
    resolvedIntegrations: ruleFacts.integrations,
  });
  const response = await options.requestSpec(prompt);
  const parsed = parseGeneratorResponse(response);

  if (parsed.kind === "missing") {
    throw new PageSpecGeneratorError(
      "missing_fields",
      "rules.md is missing required information. Add these facts to rules.md and re-run.",
      parsed.fields,
    );
  }

  const deterministicSpec = applyRulesFacts(parsed.data, ruleFacts);
  const completed = completeGeneratedPageSpec(
    deterministicSpec,
    prototype,
    parseRulesSections(rules),
    {
      hasNotFoundPage: existsSync(join(cwd, "src/pages/404.astro")),
      rulesNotFound: parseRulesNotFound(rules),
    },
  );
  warnings.push(...completed.warnings);

  if (completed.errors.length > 0) {
    throw new PageSpecGeneratorError(
      "invalid_spec",
      "The generated PageSpec is incomplete:",
      completed.errors,
    );
  }

  const generatedSpec = {
    ...completed.spec,
    designReference:
      completed.spec.designReference.type === "prototype"
        ? { ...completed.spec.designReference, fonts: prototype.fonts }
        : completed.spec.designReference,
    behaviors: applyBehaviorRecipes(completed.spec.behaviors, prototype.pages, rules),
  };
  const completedSpec = validateGeneratedPageSpec(generatedSpec);
  const contentIssues = validateSpecContent(completedSpec.data, cwd);

  if (contentIssues.length > 0) {
    throw new PageSpecGeneratorError(
      "invalid_spec",
      "The generated PageSpec has incomplete content:",
      contentIssues.map((issue) => `${issue.path}: ${issue.message}`),
    );
  }

  const json = serializePageSpec(completedSpec.data);

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, json, "utf8");

  return { outputPath, json, warnings, written: true };
}
