import { PageSpecGeneratorError } from "./errors";

export type PageSpecGeneratorOptions = {
  prototypeRoot: string;
  rulesPath: string;
  outputPath: string;
  force: boolean;
  dryRun: boolean;
};

export const DEFAULT_PAGE_SPEC_OPTIONS: PageSpecGeneratorOptions = {
  prototypeRoot: "prototype",
  rulesPath: "rules.md",
  outputPath: "page-spec.json",
  force: false,
  dryRun: false,
};

const VALUE_FLAGS: Record<string, "prototypeRoot" | "rulesPath" | "outputPath"> = {
  "--prototype": "prototypeRoot",
  "--rules": "rulesPath",
  "--out": "outputPath",
};

const BOOLEAN_FLAGS: Record<string, "force" | "dryRun"> = {
  "--force": "force",
  "--dry-run": "dryRun",
};

export function isHelpRequest(argv: readonly string[]): boolean {
  return argv.includes("--help") || argv.includes("-h");
}

function splitFlag(argument: string): { name: string; value?: string } {
  const separator = argument.indexOf("=");
  if (separator === -1) {
    return { name: argument };
  }

  return {
    name: argument.slice(0, separator),
    value: argument.slice(separator + 1),
  };
}

export function parsePageSpecArgs(
  argv: readonly string[],
  defaults: PageSpecGeneratorOptions = DEFAULT_PAGE_SPEC_OPTIONS,
): PageSpecGeneratorOptions {
  const options: PageSpecGeneratorOptions = { ...defaults };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === "--help" || argument === "-h") {
      continue;
    }

    const { name, value } = splitFlag(argument);
    const booleanKey = BOOLEAN_FLAGS[name];

    if (booleanKey) {
      if (value !== undefined) {
        throw new PageSpecGeneratorError(
          "invalid_arguments",
          `Flag "${name}" does not take a value.`,
        );
      }
      options[booleanKey] = true;
      continue;
    }

    const key = VALUE_FLAGS[name];

    if (!key) {
      throw new PageSpecGeneratorError(
        "invalid_arguments",
        `Unknown argument "${argument}". Run with --help to list the supported flags.`,
      );
    }

    const resolvedValue = value ?? argv[index + 1];
    if (resolvedValue === undefined || resolvedValue.length === 0 || resolvedValue.startsWith("--")) {
      throw new PageSpecGeneratorError(
        "invalid_arguments",
        `Flag "${name}" requires a value.`,
      );
    }

    options[key] = resolvedValue;
    if (value === undefined) {
      index += 1;
    }
  }

  return options;
}

export function pageSpecGeneratorUsage(): string {
  return [
    "Usage: npm run page-spec:generate -- [options]",
    "",
    "Generates page-spec.json from rules.md and the prototype package.",
    "The command validates the result before writing anything.",
    "",
    "Options:",
    "  --prototype <dir>  Prototype root (default: prototype)",
    "  --rules <file>     Rules file with the project facts (default: rules.md)",
    "  --out <file>       Output path (default: page-spec.json)",
    "  --force            Overwrite an existing output file",
    "  --dry-run          Print the validated JSON without writing",
    "  --help             Show this message",
    "",
    "Examples:",
    "  npm run page-spec:generate -- --dry-run",
    "  npm run page-spec:generate -- --rules briefs/acme.md --out page-spec.json",
  ].join("\n");
}
