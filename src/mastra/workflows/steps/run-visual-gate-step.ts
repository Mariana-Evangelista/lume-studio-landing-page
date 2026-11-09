import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";
import { writeFile, mkdir, access } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import type { PageSpec } from "../../../engine/schemas";
import { FinalGateSchema } from "./loop-steps";

const execFileAsync = promisify(execFile);

async function waitForServer(url: string, timeoutMs: number): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      void 0;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Preview server did not respond at ${url} within ${timeoutMs}ms.`);
}

export const runVisualGateStep = createStep({
  id: "run-visual-gate",
  inputSchema: FinalGateSchema,
  outputSchema: FinalGateSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    if (inputData.gateError) {
      console.warn("⏭️ [run-visual-gate] Skipping visual comparison due to previous failures.");
      return inputData;
    }

    if (inputData.sectionId === "global") {
      console.warn("⏭️ [run-visual-gate] Skipping: global task.");
      return inputData;
    }

    const pageSpec = inputData.pageSpec as PageSpec;

    const targetPage = inputData.pageId
      ? (pageSpec.content.pages ?? []).find((page) => page.id === inputData.pageId)
      : undefined;

    if (inputData.pageId && !targetPage) {
      return {
        ...inputData,
        gateError: `Visual Gate error: page "${inputData.pageId}" was not found in content.pages.`,
      };
    }

    const targetSections = targetPage
      ? targetPage.sections
      : (pageSpec.content.sections ?? []);

    const section = targetSections.find(
      (entry) => entry.id === inputData.sectionId
    );

    if (!section || !section.boundingBox) {
      console.warn(`⏭️ [run-visual-gate] Section "${inputData.sectionId}" has no boundingBox defined. Skipping comparison.`);
      return inputData;
    }

    const { x, y, width, height } = section.boundingBox;
    console.warn(`🖼️ [run-visual-gate] Comparing page "${targetPage?.id ?? "single-page"}" section "${inputData.sectionId}" (${width}x${height} in x:${x}, y:${y})...`);

    const referencePath = join(
      inputData.worktreePath,
      inputData.pageSpec.visualReference.imagePath
    );

    const artifactPrefix = inputData.pageId
      ? `${inputData.pageId}-${inputData.sectionId}`
      : inputData.sectionId;

    const artifactsDir = join(inputData.worktreePath, "test-results", "visual");
    const generatedPath = join(artifactsDir, `generated-${artifactPrefix}.png`);
    const diffPath = join(artifactsDir, `diff-${artifactPrefix}.png`);

    const distPath = join(inputData.worktreePath, "dist");
    try {
      await access(distPath, constants.F_OK);
    } catch {
      console.warn("🏗️ [run-visual-gate] dist/ not found. Running build...");
      await execFileAsync("npm", ["run", "build"], {
        cwd: inputData.worktreePath,
        shell: true,
      });
    }

    const PREVIEW_PORT = 4322;
    const previewUrl = `http://localhost:${PREVIEW_PORT}`;
    const pageUrl = new URL(targetPage?.path ?? "/", previewUrl).href;

    try {
      await execFileAsync("npx", ["kill-port", String(PREVIEW_PORT)], { shell: true });
    } catch {
      void 0;
    }

    console.warn(`🚀 [run-visual-gate] Starting preview on ${previewUrl}...`);

    const previewProcess = execFileAsync(
      "npx",
      ["astro", "preview", "--port", String(PREVIEW_PORT)],
      {
        cwd: inputData.worktreePath,
        shell: true,
      }
    ).catch((err: Error) => {
      console.warn(`⚠️ [run-visual-gate] Preview process error: ${err.message}`);
    });

    try {
      await waitForServer(previewUrl, 15000);

      const browser = await chromium.launch();
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1024 },
      });

      await page.goto(pageUrl, {
        waitUntil: "networkidle",
      });

      const element = page.locator(`#${inputData.sectionId}`).first();

      if ((await element.count()) === 0) {
        throw new Error(
          `Element #${inputData.sectionId} was not found on the page. Was the component rendered with the correct id?`
        );
      }

      await element.scrollIntoViewIfNeeded();
      await mkdir(artifactsDir, { recursive: true });

      const generatedBuffer = await element.screenshot({
        path: generatedPath,
      });

      await browser.close();

      const refBuffer = await sharp(referencePath)
        .extract({
          left: x,
          top: y,
          width,
          height,
        })
        .png()
        .toBuffer();

      const generatedResized = await sharp(generatedBuffer)
        .resize({
          width,
          height,
          fit: "fill",
        })
        .png()
        .toBuffer();

      const img1 = PNG.sync.read(refBuffer);
      const img2 = PNG.sync.read(generatedResized);
      const diff = new PNG({ width, height });

      const numDiffPixels = pixelmatch(
        img1.data,
        img2.data,
        diff.data,
        width,
        height,
        {
          threshold: 0.1,
        }
      );

      await writeFile(diffPath, PNG.sync.write(diff));

      const diffRatio = numDiffPixels / (width * height);
      const tolerance =
        inputData.pageSpec.acceptance?.visualTolerance ?? 0.1;

      console.warn(
        `📊 [run-visual-gate] Difference for "${inputData.sectionId}": ${(
          diffRatio * 100
        ).toFixed(2)}%`
      );

      if (diffRatio > tolerance) {
        throw new Error(
          `Visual Gate failed for section "${inputData.sectionId}": ${(
            diffRatio * 100
          ).toFixed(2)}% difference ` +
            `(tolerance: ${(tolerance * 100).toFixed(2)}%). Diff saved at: ${diffPath}`
        );
      }

      console.warn(
        `✅ [run-visual-gate] Section "${inputData.sectionId}" passed.`
      );

      return inputData;
    } catch (err) {
      console.warn(
        `⚠️ [run-visual-gate] Visual validation failed for section "${inputData.sectionId}".`
      );

      return {
        ...inputData,
        gateError: `Visual Gate error (${inputData.sectionId}): ${(err as Error).message}`,
      };
    } finally {
      try {
        await execFileAsync("npx", ["kill-port", String(PREVIEW_PORT)], {
          shell: true,
        });
      } catch {
        void 0;
      }
      await previewProcess;
    }
  },
});