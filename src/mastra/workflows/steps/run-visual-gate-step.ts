import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import z from "zod";
import type { PageSpec } from "../../../engine/schemas";

const execFileAsync = promisify(execFile);

const GateSchema = z.object({
  runId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseBranch: z.string(),
  title: z.string(),
  body: z.string(),
  pageSpec: z.any(),
  gateError: z.string().optional(),
  sectionId: z.string().optional(),
});


export const runVisualGateStep = createStep({
  id: "run-visual-gate",
  inputSchema: GateSchema,
  outputSchema: GateSchema,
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

    const pageSpec = inputData.pageSpec as PageSpec

     const section = pageSpec?.content?.sections?.find(
      (s  ) => s.id === inputData.sectionId
    );

    if (!section || !section.boundingBox) {
      console.warn(`⏭️ [run-visual-gate] Section "${inputData.sectionId}" has no boundingBox defined. Skipping comparison.`);
      return inputData;
    }

    const { x, y, width, height } = section.boundingBox;

    console.warn(`🖼️ [run-visual-gate] Comparing section "${inputData.sectionId}" (${width}x${height} in x:${x}, y:${y})...`);

    const referencePath = join(
      inputData.worktreePath,
      inputData.pageSpec.visualReference.imagePath
    );

    const artifactsDir = join(inputData.worktreePath, "test-results", "visual");
    const generatedPath = join(artifactsDir, `generated-${inputData.sectionId}.png`);
    const diffPath = join(artifactsDir, `diff-${inputData.sectionId}.png`);

    execFileAsync("npm", ["run", "preview"], {
      cwd: inputData.worktreePath,
      shell: true,
    }).catch((err: Error) => {
      console.warn(`⚠️ [run-visual-gate] Server error: ${err.message}`);
    });

    try {
      await new Promise((resolve) => setTimeout(resolve, 8000));

      const browser = await chromium.launch();
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1024 },
      });

      await page.goto("http://localhost:4321", {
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
        await execFileAsync("npx", ["kill-port", "4321"], {
          shell: true,
        });
      } catch {
        void 0;
      }
    }
  }
});