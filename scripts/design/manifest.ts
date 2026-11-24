import { extractDesignManifest } from "./extract-manifest";

type ManifestCliOptions = {
  root: string;
  entry: string;
  pageId: string;
  outputPath: string;
  captureScreenshots: boolean;
  screenshotDir?: string;
};

function parseArgs(argv: string[]): ManifestCliOptions {
  const options: ManifestCliOptions = {
    root: "prototype",
    entry: "artefacts/index.html",
    pageId: "home",
    outputPath: ".workflow/design-manifest.json",
    captureScreenshots: false,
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
    } else if (arg === "--out") {
      options.outputPath = argv[index + 1] ?? options.outputPath;
      index += 1;
    } else if (arg === "--screenshots") {
      options.captureScreenshots = true;
    } else if (arg === "--screenshot-dir") {
      options.screenshotDir = argv[index + 1] ?? options.screenshotDir;
      index += 1;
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
    captureScreenshots: options.captureScreenshots,
    screenshotDir: options.screenshotDir,
  });

  console.warn(
    `design manifest written to ${result.manifestPath ?? options.outputPath} (${result.manifest.sections.length} sections)`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
