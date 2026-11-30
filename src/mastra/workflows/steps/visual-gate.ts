import { exec, spawn, type ChildProcess } from "node:child_process";
import { constants, existsSync } from "node:fs";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";
import { chromium, type Browser, type Page } from "playwright";
import sharp from "sharp";
import {
  DesignManifestSchema,
  type DesignManifest,
  type GateError,
  type PageSpecV2,
} from "../../../engine/schemas";
import { installEsbuildNameShim } from "../../../engine/browser/name-shim";
import { toGateError } from "./gate-utils";
import { comparePngImages, isUsableReference } from "./visual-compare";
import {
  resolveExistingScreenshot,
  resolveGateViewports,
  resolveManifestSection,
  resolveScreenshotCandidates,
  resolveTargetPage,
  resolveTargetSection,
  resolveVisualReferenceMode,
  selectDesignManifestPath,
  type GateBox,
} from "./visual-gate-plan";
import { checkManifestTexts, type VisualGateTextCheck } from "./visual-text";

const execAsync = promisify(exec);

const PREVIEW_TIMEOUT_MS = 30_000;
const PAGE_TIMEOUT_MS = 30_000;
const SECTION_SETTLE_TIMEOUT_MS = 15_000;

export type VisualGateInput = {
  worktreePath: string;
  pageSpec: PageSpecV2;
  pageId?: string;
  sectionId: string;
  manifestPath?: string;
  viewports?: string[];
};

export type VisualGateComparison = {
  viewport: string;
  reference: string;
  actual: string;
  diff: string;
  diffRatio: number;
  heightDeltaRatio: number;
};

export type VisualGateResult =
  | {
      ok: true;
      status: "passed" | "skipped";
      summary: string;
      warnings: string[];
      comparisons: VisualGateComparison[];
      textChecks?: VisualGateTextCheck[];
    }
  | {
      ok: false;
      status: "failed";
      summary: string;
      warnings: string[];
      comparisons: VisualGateComparison[];
      textChecks?: VisualGateTextCheck[];
      gateError: GateError;
    };

type PreviewHandle = {
  url: string;
  close: () => Promise<void>;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function artifactKey(...parts: Array<string | undefined>): string {
  return parts
    .filter((part): part is string => Boolean(part))
    .join("-")
    .replace(/[^a-zA-Z0-9._-]+/g, "-");
}

function toWorktreeRelative(worktreePath: string, path: string): string {
  return path.slice(worktreePath.length + 1).replaceAll("\\", "/");
}

async function readDesignManifest(
  worktreePath: string,
  manifestPath: string,
): Promise<{ manifest?: DesignManifest; warning?: string }> {
  const path = join(worktreePath, manifestPath);
  if (!existsSync(path)) {
    return { warning: `${manifestPath} was not found.` };
  }

  try {
    const parsed = DesignManifestSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
    if (!parsed.success) {
      return {
        warning: `${manifestPath} is invalid: ${parsed.error.issues
          .map((issue) => issue.message)
          .join("; ")}`,
      };
    }
    return { manifest: parsed.data };
  } catch (error) {
    return {
      warning: `${manifestPath} is unreadable: ${errorMessage(error)}`,
    };
  }
}

async function ensureDist(worktreePath: string): Promise<void> {
  try {
    await access(join(worktreePath, "dist"), constants.F_OK);
  } catch {
    await execAsync("npm run build", {
      cwd: worktreePath,
      timeout: 300_000,
      maxBuffer: 20 * 1024 * 1024,
    });
  }
}

async function getEphemeralPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not reserve an ephemeral preview port."));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(
  url: string,
  timeoutMs: number,
  getOutput: () => string,
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) return;
    } catch {
      void 0;
    }
    await delay(500);
  }
  throw new Error(
    `Preview server did not respond at ${url} within ${timeoutMs}ms.\n${getOutput().slice(-2_000)}`,
  );
}

async function stopPreview(child: ChildProcess): Promise<void> {
  if (!child.pid || child.exitCode !== null) return;

  const exited = new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
  });

  if (process.platform === "win32") {
    await execAsync(`taskkill /pid ${child.pid} /T /F`).catch(() => undefined);
  } else {
    child.kill("SIGTERM");
  }

  await Promise.race([exited, delay(5_000)]);
}

async function startPreview(worktreePath: string): Promise<PreviewHandle> {
  await ensureDist(worktreePath);
  const port = await getEphemeralPort();
  const url = `http://127.0.0.1:${port}`;
  let output = "";
  const previewArgs = ["astro", "preview", "--host", "127.0.0.1", "--port", String(port)];
  const child =
    process.platform === "win32"
      ? spawn("cmd.exe", ["/d", "/s", "/c", `npx ${previewArgs.join(" ")}`], {
          cwd: worktreePath,
          stdio: ["ignore", "pipe", "pipe"],
        })
      : spawn("npx", previewArgs, {
          cwd: worktreePath,
          stdio: ["ignore", "pipe", "pipe"],
        });
  child.stdout?.on("data", (chunk: Buffer | string) => {
    output += String(chunk);
  });
  child.stderr?.on("data", (chunk: Buffer | string) => {
    output += String(chunk);
  });

  const getOutput = (): string => output;

  try {
    await waitForServer(url, PREVIEW_TIMEOUT_MS, getOutput);
  } catch (error) {
    await stopPreview(child);
    throw new Error(`${errorMessage(error)}\n${getOutput().slice(-2_000)}`, {
      cause: error,
    });
  }

  return {
    url,
    close: () => stopPreview(child),
  };
}

function cssString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\a ");
}

function sectionLocator(page: Page, sectionId: string) {
  return page.locator(`[id="${cssString(sectionId)}"]`).first();
}

type CapturedSection = {
  screenshot: Buffer;
  sectionText: string;
  pageText: string;
};

async function captureSection(
  browser: Browser,
  input: {
    url: string;
    viewport: {
      width: number;
      height: number;
      isMobile: boolean;
      deviceScaleFactor?: number;
    };
    sectionId: string;
    outputPath: string;
  },
): Promise<CapturedSection> {
  const context = await browser.newContext({
    viewport: {
      width: input.viewport.width,
      height: input.viewport.height,
    },
    deviceScaleFactor: input.viewport.deviceScaleFactor ?? 1,
    isMobile: input.viewport.isMobile,
    reducedMotion: "reduce",
  });

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.setDefaultNavigationTimeout(PAGE_TIMEOUT_MS);
    await page.goto(input.url, { waitUntil: "networkidle" });
    await installEsbuildNameShim(page);
    await withTimeout(
      page.evaluate(async () => {
        await document.fonts.ready;
        return true;
      }),
      SECTION_SETTLE_TIMEOUT_MS,
      `Timed out waiting for fonts in section "${input.sectionId}".`,
    );

    let element = sectionLocator(page, input.sectionId);
    if ((await element.count()) === 0) {
      element = page.locator(`[data-section="${cssString(input.sectionId)}"]`).first();
    }
    if ((await element.count()) === 0) {
      throw new Error(
        `Element #${input.sectionId} or [data-section="${input.sectionId}"] was not found on the page.`,
      );
    }

    await element.scrollIntoViewIfNeeded();
    const pendingImages = await withTimeout(
      element.evaluate(async (target) => {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => window.setTimeout(resolve, 5_000)),
        ]);

        const images = Array.from(target.querySelectorAll("img"));
        for (const image of images) {
          image.loading = "eager";
        }

        const pending: string[] = [];
        const waitForImage = (image: HTMLImageElement) =>
          new Promise<void>((resolve) => {
            const finish = () => {
              window.clearTimeout(timer);
              void image
                .decode()
                .catch(() => undefined)
                .finally(resolve);
            };
            if (image.complete) {
              void image
                .decode()
                .catch(() => undefined)
                .finally(resolve);
              return;
            }
            const timer = window.setTimeout(() => {
              pending.push(image.currentSrc || image.src || "img");
              resolve();
            }, 5_000);
            image.addEventListener("load", finish, { once: true });
            image.addEventListener("error", finish, { once: true });
          });

        await Promise.all(images.map(waitForImage));

        for (const video of Array.from(document.querySelectorAll("video"))) {
          try {
            video.pause();
            video.currentTime = 0;
          } catch {
            continue;
          }
        }

        for (const node of Array.from(document.querySelectorAll("[data-visual-ignore]"))) {
          if (node instanceof HTMLElement) node.style.visibility = "hidden";
        }

        for (const node of Array.from(document.querySelectorAll("body *"))) {
          if (!(node instanceof HTMLElement)) continue;
          if (target.contains(node) || node.contains(target)) continue;
          const style = window.getComputedStyle(node);
          if (style.position === "fixed" || style.position === "sticky") {
            node.style.visibility = "hidden";
          }
        }

        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });

        return pending;
      }),
      SECTION_SETTLE_TIMEOUT_MS,
      `Timed out preparing section "${input.sectionId}" for capture.`,
    );

    if (pendingImages.length > 0) {
      console.warn(
        `⚠️ [visual-gate] ${input.sectionId}: ${pendingImages.length} image(s) did not load within 5s (${[...new Set(pendingImages)].slice(0, 3).join(", ")}).`,
      );
    }

    const [sectionText, pageText, screenshot] = await Promise.all([
      element.innerText(),
      page.locator("body").innerText(),
      element.screenshot({
        path: input.outputPath,
        animations: "disabled",
      }),
    ]);

    return { screenshot, sectionText, pageText };
  } finally {
    await context.close();
  }
}

async function cropReference(reference: Buffer, crop: GateBox): Promise<Buffer | undefined> {
  const metadata = await sharp(reference).metadata();
  if (!isUsableReference(metadata.width, metadata.height)) return undefined;

  const left = Math.max(0, Math.min(Math.round(crop.x), (metadata.width ?? 1) - 1));
  const top = Math.max(0, Math.min(Math.round(crop.y), (metadata.height ?? 1) - 1));
  const width = Math.min(Math.round(crop.width), (metadata.width ?? 1) - left);
  const height = Math.min(Math.round(crop.height), (metadata.height ?? 1) - top);
  if (!isUsableReference(width, height)) return undefined;

  return sharp(reference).extract({ left, top, width, height }).png().toBuffer();
}

export async function runVisualGate(input: VisualGateInput): Promise<VisualGateResult> {
  const warnings: string[] = [];
  const { pageSpec } = input;
  const section = resolveTargetSection(pageSpec, input.pageId, input.sectionId);

  if (input.sectionId === "global") {
    return {
      ok: true,
      status: "skipped",
      summary: "Visual gate skipped: global tasks have no section screenshot.",
      warnings,
      comparisons: [],
    };
  }

  if (input.pageId && !resolveTargetPage(pageSpec, input.pageId)) {
    const summary = `Visual gate failed: page "${input.pageId}" was not found in content.pages.`;
    return {
      ok: false,
      status: "failed",
      summary,
      warnings,
      comparisons: [],
      gateError: toGateError({
        gate: "visual",
        command: "prototype-section-compare",
        summary,
        source: "engine",
      }),
    };
  }

  if (!section) {
    const summary = `Visual gate failed: section "${input.sectionId}" is not declared in the PageSpec.`;
    return {
      ok: false,
      status: "failed",
      summary,
      warnings,
      comparisons: [],
      gateError: toGateError({
        gate: "visual",
        command: "prototype-section-compare",
        summary,
        source: "engine",
      }),
    };
  }

  const mode = resolveVisualReferenceMode(pageSpec);
  const manifestPath =
    input.manifestPath ?? selectDesignManifestPath(input.worktreePath, input.pageId);
  let manifest: DesignManifest | undefined;

  if (mode.mode === "prototype") {
    const loaded = await readDesignManifest(input.worktreePath, manifestPath);
    manifest = loaded.manifest;
    if (loaded.warning) {
      const summary = `Visual gate failed: ${loaded.warning}`;
      return {
        ok: false,
        status: "failed",
        summary,
        warnings,
        comparisons: [],
        gateError: toGateError({
          gate: "visual",
          command: "prototype-section-compare",
          summary,
          source: "engine",
        }),
      };
    }
  } else if (!section.boundingBox) {
    return {
      ok: true,
      status: "skipped",
      summary: `Visual gate skipped: image reference has no boundingBox for section "${input.sectionId}".`,
      warnings,
      comparisons: [],
    };
  }

  const resolvedViewports = resolveGateViewports(pageSpec, manifest);
  const requestedViewports = input.viewports?.filter(Boolean);
  const viewports =
    requestedViewports && requestedViewports.length > 0
      ? resolvedViewports.filter((viewport) => requestedViewports.includes(viewport.name))
      : resolvedViewports;

  if (viewports.length === 0) {
    return {
      ok: true,
      status: "skipped",
      summary: `Visual gate skipped: none of the requested viewports (${requestedViewports?.join(", ")}) are configured for section "${input.sectionId}".`,
      warnings,
      comparisons: [],
    };
  }

  const planned = viewports.map((viewport) => ({
    viewport,
    candidates: resolveScreenshotCandidates({
      pageSpec,
      manifest,
      pageId: input.pageId,
      sectionId: input.sectionId,
      viewport,
    }),
  }));
  const available = planned.flatMap((entry) => {
    const screenshot = resolveExistingScreenshot(input.worktreePath, entry.candidates);
    return screenshot ? [{ ...entry, screenshot }] : [];
  });

  if (available.length === 0) {
    const checked = planned.flatMap((entry) =>
      entry.candidates.map((candidate) => candidate.relativePath),
    );
    const summary = [
      `Visual gate failed: no reference screenshots were found for section "${input.sectionId}" (${mode.mode}).`,
      checked.length > 0
        ? `Checked: ${[...new Set(checked)].join(", ")}.`
        : "The design package does not expose screenshot paths.",
    ].join(" ");
    return {
      ok: false,
      status: "failed",
      summary,
      warnings,
      comparisons: [],
      gateError: toGateError({
        gate: "visual",
        command: "prototype-section-compare",
        summary,
        source: "engine",
      }),
    };
  }

  const availableNames = new Set(available.map((entry) => entry.viewport.name));
  const missingViewports = planned
    .filter((entry) => !availableNames.has(entry.viewport.name))
    .map((entry) => entry.viewport.name);
  if (missingViewports.length > 0) {
    warnings.push(`No screenshot for ${missingViewports.join(", ")}; those viewports are skipped.`);
  }

  const prepared: Array<(typeof available)[number] & { reference: Buffer }> = [];
  for (const entry of available) {
    const { viewport, screenshot } = entry;
    if (screenshot.source === "page-full" && !screenshot.crop) {
      warnings.push(
        `Full-page reference ${screenshot.relativePath} has no boundingBox for ${viewport.name}; viewport ${viewport.name} is skipped.`,
      );
      continue;
    }

    let reference: Buffer = await readFile(screenshot.absolutePath);
    const metadata = await sharp(reference).metadata();
    if (!isUsableReference(metadata.width, metadata.height)) {
      warnings.push(
        `Reference ${screenshot.relativePath} is a placeholder (${metadata.width ?? 0}x${metadata.height ?? 0}); viewport ${viewport.name} is skipped.`,
      );
      continue;
    }

    if (screenshot.crop) {
      const cropped = await cropReference(reference, screenshot.crop);
      if (!cropped) {
        warnings.push(
          `Reference ${screenshot.relativePath} cannot be cropped to the ${viewport.name} bounding box; viewport ${viewport.name} is skipped.`,
        );
        continue;
      }
      reference = cropped;
    }

    prepared.push({ ...entry, reference });
  }

  if (prepared.length === 0) {
    return {
      ok: true,
      status: "skipped",
      summary: `Visual gate skipped: no usable reference screenshot for section "${input.sectionId}" (${mode.mode}).`,
      warnings,
      comparisons: [],
    };
  }

  const targetPage = resolveTargetPage(pageSpec, input.pageId);
  const pagePath = targetPage?.path ?? "/";
  const tolerance = pageSpec.acceptance?.visualTolerance ?? 0.1;
  const artifactsDir = join(input.worktreePath, "test-results", "visual");
  const comparisons: VisualGateComparison[] = [];
  const textChecks: VisualGateTextCheck[] = [];
  const failures: string[] = [];
  const writtenArtifacts: string[] = [];
  const manifestSection = manifest
    ? resolveManifestSection(manifest, input.pageId ?? "index", input.sectionId)
    : undefined;

  let preview: PreviewHandle | undefined;
  let browser: Browser | undefined;

  try {
    await mkdir(artifactsDir, { recursive: true });
    preview = await startPreview(input.worktreePath);
    const pageUrl = new URL(pagePath, `${preview.url}/`).href;
    browser = await chromium.launch();

    for (const entry of prepared) {
      const { viewport, screenshot, reference } = entry;
      const key = artifactKey(input.pageId, input.sectionId, viewport.name, screenshot.source);
      const actualPath = join(artifactsDir, `actual-${key}.png`);
      const referencePath = join(artifactsDir, `reference-${key}.png`);
      const diffPath = join(artifactsDir, `diff-${key}.png`);
      const relative = (path: string): string => toWorktreeRelative(input.worktreePath, path);

      await writeFile(referencePath, reference);
      writtenArtifacts.push(relative(referencePath));
      const captured = await captureSection(browser, {
        url: pageUrl,
        viewport,
        sectionId: input.sectionId,
        outputPath: actualPath,
      });
      writtenArtifacts.push(relative(actualPath));
      const comparison = await comparePngImages(reference, captured.screenshot);

      await writeFile(diffPath, comparison.diff);
      writtenArtifacts.push(relative(diffPath));

      comparisons.push({
        viewport: viewport.name,
        reference: relative(referencePath),
        actual: relative(actualPath),
        diff: relative(diffPath),
        diffRatio: comparison.diffRatio,
        heightDeltaRatio: comparison.heightDeltaRatio,
      });

      if (manifestSection) {
        const sectionCheck = checkManifestTexts({
          viewport: viewport.name,
          sectionId: input.sectionId,
          expected: manifestSection.texts[viewport.name] ?? [],
          actualText: captured.sectionText,
        });
        textChecks.push(sectionCheck);
        failures.push(
          ...sectionCheck.missing.map(
            (text) => `${viewport.name}: missing text "${text}" in section "${input.sectionId}"`,
          ),
        );
        warnings.push(
          ...sectionCheck.truncated.map(
            (text) => `${viewport.name}: prototype text "${text}" is truncated.`,
          ),
        );

        const pageExpected = manifest?.pageTexts[viewport.name] ?? [];
        if (pageExpected.length > 0) {
          const pageCheck = checkManifestTexts({
            viewport: viewport.name,
            sectionId: "page",
            expected: pageExpected,
            actualText: captured.pageText,
          });
          textChecks.push(pageCheck);
          failures.push(
            ...pageCheck.missing.map((text) => `${viewport.name}: missing page text "${text}"`),
          );
          warnings.push(
            ...pageCheck.truncated.map(
              (text) => `${viewport.name}: prototype page text "${text}" is truncated.`,
            ),
          );
        }
      }

      const heightNote =
        comparison.heightDeltaRatio > 0.001
          ? ` (height delta ${(comparison.heightDeltaRatio * 100).toFixed(2)}%)`
          : "";
      console.warn(
        `📊 [visual-gate] ${viewport.name}: ${(comparison.diffRatio * 100).toFixed(
          2,
        )}% difference${comparison.resized ? " (screenshot resized to reference width)" : ""}${heightNote}`,
      );

      if (comparison.diffRatio > tolerance) {
        failures.push(
          `${viewport.name}: ${(comparison.diffRatio * 100).toFixed(2)}% > ${(
            tolerance * 100
          ).toFixed(2)}% (${relative(diffPath)})${heightNote}`,
        );
      }
    }
  } catch (error) {
    const artifacts = [...new Set(writtenArtifacts)];
    const summary = `Visual gate failed for section "${input.sectionId}": ${errorMessage(error)}`;
    return {
      ok: false,
      status: "failed",
      summary,
      warnings,
      comparisons,
      textChecks,
      gateError: toGateError({
        gate: "visual",
        command: "prototype-section-compare",
        error,
        summary,
        artifacts,
      }),
    };
  } finally {
    await browser?.close().catch(() => undefined);
    await preview?.close().catch(() => undefined);
  }

  if (comparisons.length === 0) {
    return {
      ok: true,
      status: "skipped",
      summary: `Visual gate skipped: no usable prototype screenshot for section "${input.sectionId}".`,
      warnings,
      comparisons,
      textChecks,
    };
  }

  if (failures.length > 0) {
    const summary = `Visual gate failed for section "${input.sectionId}" (${mode.mode}):\n${failures.join("\n")}`;
    const artifacts = [...new Set(writtenArtifacts)];
    return {
      ok: false,
      status: "failed",
      summary,
      warnings,
      comparisons,
      textChecks,
      gateError: toGateError({
        gate: "visual",
        command: "prototype-section-compare",
        summary,
        artifacts,
      }),
    };
  }

  return {
    ok: true,
    status: "passed",
    summary: `Visual gate passed for section "${input.sectionId}" at ${comparisons
      .map((comparison) => comparison.viewport)
      .join(", ")}.`,
    warnings,
    comparisons,
    textChecks,
  };
}
