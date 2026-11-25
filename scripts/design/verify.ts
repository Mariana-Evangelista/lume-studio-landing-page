import { validatePrototypePackage } from "./prototype-package";

type VerifyOptions = {
  root: string;
  strict: boolean;
  json: boolean;
  locales?: string[];
  defaultLocale?: string;
};

function parseArgs(argv: string[]): VerifyOptions {
  const options: VerifyOptions = { root: "prototype", strict: false, json: false };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--root") {
      options.root = argv[index + 1] ?? options.root;
      index += 1;
    } else if (arg === "--strict") {
      options.strict = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--locales") {
      options.locales = (argv[index + 1] ?? "")
        .split(",")
        .map((locale) => locale.trim())
        .filter(Boolean);
      index += 1;
    } else if (arg === "--default-locale") {
      options.defaultLocale = argv[index + 1] ?? options.defaultLocale;
      index += 1;
    }
  }

  return options;
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const result = validatePrototypePackage(options.root, {
    allowMissingRoot: !options.strict,
    requireScreenshots: options.strict,
    locales: options.locales,
    defaultLocale: options.defaultLocale,
  });

  if (options.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    for (const warning of result.warnings) {
      console.warn(`warning: ${warning}`);
    }
    if (!result.success) {
      for (const error of result.errors) {
        console.error(`error: [${error.code}] ${error.path}: ${error.message}`);
      }
    }
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

main();
