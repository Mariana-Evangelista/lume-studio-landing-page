import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { FinalGateSchema } from "./loop-steps";

const execFileAsync = promisify(execFile);



export const runVisualGateStep = createStep({
  id: "run-visual-gate",
  inputSchema: FinalGateSchema,
  outputSchema: FinalGateSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    console.warn("🖼️ [run-visual-gate] Comparing generated page with reference...");

    const referencePath = join(
      inputData.worktreePath,
      inputData.pageSpec.visualReference.imagePath
    );

    const artifactsDir = join(inputData.worktreePath, "test-results", "visual");
    const generatedPath = join(artifactsDir, "generated.png");
    const diffPath = join(artifactsDir, "diff.png");

    execFileAsync("npm", ["run", "preview"], {
      cwd: inputData.worktreePath,
      shell: true,
    }).catch((err: Error) => {
      console.warn(`⚠️ [run-visual-gate] Server error: ${err.message}`);
    });

    try {
      await new Promise((r) => setTimeout(r, 8000));

      console.warn("📸 [run-visual-gate] Capturing screenshot...");

      const browser = await chromium.launch();
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });

      await page.goto("http://localhost:4321", {
        waitUntil: "networkidle",
      });

      await mkdir(artifactsDir, { recursive: true });

      await page.screenshot({
        path: generatedPath,
        fullPage: true,
      });

      await browser.close();

      console.warn("🔍 [run-visual-gate] Comparing images...");

      const refBuffer = await sharp(referencePath)
        .resize({ width: 1440 })
        .png()
        .toBuffer();

      const img1 = PNG.sync.read(refBuffer);
      const img2 = PNG.sync.read(await readFile(generatedPath));

      const width = Math.min(img1.width, img2.width);
      const height = Math.min(img1.height, img2.height);

      const diff = new PNG({
        width,
        height,
      });

      const numDiffPixels = pixelmatch(
        img1.data.subarray(0, width * height * 4),
        img2.data.subarray(0, width * height * 4),
        diff.data,
        width,
        height,
        {
          threshold: 0.1,
        }
      );

      await writeFile(diffPath, PNG.sync.write(diff));

      const diffRatio = numDiffPixels / (width * height);

      console.warn(
        `📊 [run-visual-gate] Difference: ${(diffRatio * 100).toFixed(2)}%`
      );

      const tolerance =
        inputData.pageSpec.acceptance?.visualTolerance ?? 0.1;

      if (diffRatio > tolerance) {
        throw new Error(
          `Visual Gate failed: ${(diffRatio * 100).toFixed(2)}% difference ` +
            `(tolerance: ${(tolerance * 100).toFixed(2)}%).\n` +
            `Check the diff at: ${diffPath}`
        );
      }

      console.warn(
        "✅ [run-visual-gate] Visual validation passed within tolerance."
      );

      return inputData;
    } catch (err) {
      const error = err as Error;

      throw new Error(`Visual Gate error: ${error.message}`, {
        cause: err,
      });
    } finally {
      try {
        await execFileAsync("npx", ["kill-port", "4321"], {
          shell: true,
        });
      } catch {
        void 0;
      }
    }
  },
});