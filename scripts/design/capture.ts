import { extractDesignManifest } from "./extract-manifest";

type CaptureCliOptions = {
  root: string;
  entry: string;
  pageId: string;
  outputDir: string;
  outputPath: string;
  force: boolean;
};

function parseArgs(argv: string[]): CaptureCliOptions {
  const options: CaptureCliOptions = {
    root: "prototype",
    entry: "artefacts/index.html",
    pageId: "home",
    outputDir: ".workflow/prototype-screenshots",
    outputPath: ".workflow/design-manifest.json",
    force: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--root") {
      options.root = argv[index + 1] ?? options.root;
      index += 1;
    } else if (arg === "--entry") {
      options.entry = argv[index + 1] ?? options.entry;
      index += 1;
    } else if (arg === "--page-id") {
      options.pageId = argv[index + 1] ?? options.pageId;
      index += 1;
    } else if (arg === "--out-dir") {
      options.outputDir = argv[index + 1] ?? options.outputDir;
      index += 1;
    } else if (arg === "--manifest") {
      options.outputPath = argv[index + 1] ?? options.outputPath;
      index += 1;
    } else if (arg === "--force") {
      options.force = true;
    }
  }

  return options;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const result = await extractDesignManifest({
    root: options.root,
    entry: options.entry,
    pageId: options.pageId,
    outputPath: options.outputPath,
    captureScreenshots: true,
    screenshotDir: options.outputDir,
  });

  console.warn(
    `captured ${result.manifest.sections.length} sections to ${result.screenshotDir} (force=${options.force})`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
