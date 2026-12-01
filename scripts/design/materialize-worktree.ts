import { exec, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { EngineFailureError } from "../../src/engine/failures/failure";
import { PageSpecV2Schema, type PageSpecV2, type PageV2 } from "../../src/engine/schemas";
import { materializeContent } from "./materialize-content";

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

const RENDERED_ICON_PATHS = [
  "public/apple-touch-icon.png",
  "public/icon-192.png",
  "public/icon-512.png",
] as const;

const PROVIDED_BRAND_PATHS = [
  "public/favicon.ico",
  "public/favicon.svg",
  "public/og.png",
  ...RENDERED_ICON_PATHS,
] as const;

const COMMAND_TIMEOUT_MS = 300_000;
const MATERIALIZE_COMMIT_MESSAGE = "chore(worktree): materialize design inputs";
const GAP_MESSAGE_LIMIT = 8;

export type WorktreeCommandRunner = (
  command: string,
  options: { cwd: string; timeout: number },
) => Promise<void>;

export type PrepareWorktreeResult = {
  materialized: boolean;
  regeneratedIcons: boolean;
  committed: boolean;
  gaps: string[];
};

export type PrepareWorktreeOptions = {
  worktreePath: string;
  pageSpec: unknown;
  runCommand?: WorktreeCommandRunner;
};

const defaultCommandRunner: WorktreeCommandRunner = async (command, options) => {
  await execAsync(command, options);
};

export function expectedPages(spec: PageSpecV2): PageV2[] {
  if (spec.content.pages.length > 0) {
    return spec.content.pages;
  }

  return [
    {
      id: "index",
      path: "/",
      name: spec.project.name,
      type: "landing",
      sections: spec.content.sections,
    },
  ];
}

export function parsePageSpec(pageSpec: unknown): PageSpecV2 {
  const parsed = PageSpecV2Schema.safeParse(pageSpec);

  if (!parsed.success) {
    throw new EngineFailureError({
      gate: "page-spec",
      summary: `The PageSpec passed to the worktree materializer is invalid: ${parsed.error.issues
        .map((issue) => `[${issue.path.join(".") || "page-spec"}] ${issue.message}`)
        .join("; ")}`,
    });
  }

  return parsed.data;
}

function localFontFiles(spec: PageSpecV2): string[] {
  if (spec.designReference.type !== "prototype") return [];

  return spec.designReference.fonts
    .filter((font) => font.source === "local")
    .flatMap((font) => font.files);
}

async function readIfPresent(path: string): Promise<string | undefined> {
  if (!existsSync(path)) return undefined;
  return readFile(path, "utf8").catch(() => undefined);
}

/**
 * Reports why the design inputs of a worktree are not materialized yet. An empty
 * list means the worktree already matches the PageSpec and needs no preparation.
 */
export async function describeMaterializationGaps(options: {
  worktreePath: string;
  pageSpec: unknown;
}): Promise<string[]> {
  const spec = parsePageSpec(options.pageSpec);
  const root = options.worktreePath;
  const gaps = new Set<string>();

  const siteContent = await readIfPresent(join(root, "src/static-data/site-content.ts"));
  if (siteContent === undefined) {
    gaps.add("src/static-data/site-content.ts is missing");
  }

  const pagesSource = await readIfPresent(join(root, "src/static-data/pages.ts"));
  if (pagesSource === undefined) {
    gaps.add("src/static-data/pages.ts is missing");
  } else {
    for (const page of expectedPages(spec)) {
      if (!pagesSource.includes(`"${page.id}"`)) {
        gaps.add(`src/static-data/pages.ts does not define page "${page.id}"`);
      }
      if (!pagesSource.includes(`"${page.path}"`)) {
        gaps.add(`src/static-data/pages.ts does not define path "${page.path}"`);
      }
      for (const section of page.sections) {
        if (!pagesSource.includes(`"${section.id}"`)) {
          gaps.add(`src/static-data/pages.ts does not define section "${section.id}"`);
        }
      }
    }
  }

  const siteSource = await readIfPresent(join(root, "src/config/site.ts"));
  if (siteSource === undefined) {
    gaps.add("src/config/site.ts is missing");
  } else {
    if (!siteSource.includes(spec.project.name)) {
      gaps.add(`src/config/site.ts does not use the project name "${spec.project.name}"`);
    }
    const baseUrl = spec.project.baseUrl;
    if (baseUrl && !siteSource.includes(baseUrl)) {
      gaps.add(`src/config/site.ts does not use the base URL "${baseUrl}"`);
    }
  }

  const fonts = localFontFiles(spec);
  for (const file of fonts) {
    if (!existsSync(resolve(root, file))) {
      gaps.add(`declared font file "${file}" is missing`);
    }
  }

  if (fonts.length > 0) {
    const styles = await readIfPresent(join(root, "src/styles/global.css"));
    if (styles === undefined || !styles.includes("@font-face")) {
      gaps.add("src/styles/global.css is missing the generated @font-face rules");
    }
  }

  for (const asset of PROVIDED_BRAND_PATHS) {
    if (!existsSync(join(root, asset))) {
      gaps.add(`brand asset "${asset}" is missing`);
    }
  }

  return [...gaps];
}

function formatGaps(gaps: readonly string[]): string {
  const shown = gaps.slice(0, GAP_MESSAGE_LIMIT).map((gap) => `- ${gap}`);
  const hidden = gaps.length - shown.length;
  if (hidden > 0) {
    shown.push(`- ${hidden} more gap(s)`);
  }
  return shown.join("\n");
}

async function runCommandOrFail(
  runner: WorktreeCommandRunner,
  command: string,
  worktreePath: string,
): Promise<void> {
  try {
    await runner(command, { cwd: worktreePath, timeout: COMMAND_TIMEOUT_MS });
  } catch (error) {
    throw new EngineFailureError({
      gate: "materialize",
      command,
      summary: `Worktree preparation failed at "${command}".\n${error instanceof Error ? error.message : String(error)}`,
      cause: error,
    });
  }
}

async function stageAndCommit(worktreePath: string): Promise<boolean> {
  const status = await execFileAsync("git", ["status", "--porcelain"], { cwd: worktreePath });
  if (status.stdout.trim().length === 0) return false;

  await execFileAsync("git", ["add", "-A"], { cwd: worktreePath });
  const staged = await execFileAsync("git", ["diff", "--cached", "--name-only"], {
    cwd: worktreePath,
  });
  if (staged.stdout.trim().length === 0) return false;

  try {
    await execFileAsync("git", ["commit", "-m", MATERIALIZE_COMMIT_MESSAGE], {
      cwd: worktreePath,
    });
  } catch (error) {
    throw new EngineFailureError({
      gate: "materialize",
      command: `git commit -m "${MATERIALIZE_COMMIT_MESSAGE}"`,
      summary: `Could not commit the materialized design inputs in the worktree.\n${error instanceof Error ? error.message : String(error)}`,
      cause: error,
    });
  }

  return true;
}

/**
 * Materializes copy, pages, site config, fonts and theme tokens inside a task
 * worktree, regenerates the composed icons and validates the brand assets. The
 * generated files are committed so the task branch and its PR stay in sync with
 * the PageSpec. Running it on an already materialized worktree is a no-op.
 */
export async function prepareWorktreeInputs(
  options: PrepareWorktreeOptions,
): Promise<PrepareWorktreeResult> {
  const root = options.worktreePath;
  const runner = options.runCommand ?? defaultCommandRunner;
  const spec = parsePageSpec(options.pageSpec);
  const gaps = await describeMaterializationGaps({ worktreePath: root, pageSpec: spec });

  let materialized = false;
  if (gaps.length > 0) {
    const result = await materializeContent({ root, spec, force: true });

    if (!result.success) {
      throw new EngineFailureError({
        gate: "materialize",
        command: "npm run content:materialize",
        summary: [
          "Could not materialize the design inputs in the worktree:",
          ...result.errors.map((error) => `[${error.code}] ${error.path}: ${error.message}`),
        ].join("\n"),
      });
    }

    materialized = true;
  }

  const missingIcons = RENDERED_ICON_PATHS.some((path) => !existsSync(join(root, path)));
  const regeneratedIcons = materialized || missingIcons;
  if (regeneratedIcons) {
    await runCommandOrFail(runner, "npm run generate:icons", root);
  }

  await runCommandOrFail(runner, "npm run check:brand-assets", root);

  const committed = await stageAndCommit(root);

  return { materialized, regeneratedIcons, committed, gaps };
}

export function describeGaps(gaps: readonly string[]): string {
  return formatGaps(gaps);
}
