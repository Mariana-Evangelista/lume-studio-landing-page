import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";

const execFileAsync = promisify(execFile);

const inputSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
});

export const designManifestStep = createStep({
  id: "design-manifest",
  inputSchema,
  outputSchema: inputSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    const normalized = normalizePageSpec(inputData.pageSpec);
    if (!normalized.success) {
      const details = normalized.errors
        .map((error) => `[${error.path}] ${error.message}`)
        .join("\n");
      throw new Error(`PageSpec invalid while preparing the design manifest:\n${details}`);
    }

    const pageSpec = normalized.data;
    if (pageSpec.designReference.type !== "prototype") {
      return { ...inputData, pageSpec };
    }

    const root = pageSpec.designReference.root;
    const firstPage = pageSpec.content.pages?.[0];
    const entry = firstPage?.source
      ? `artefacts/${firstPage.source.replace(/^\/+/, "")}`
      : pageSpec.designReference.entry;
    const pageId = firstPage?.id ?? "home";

    const options = {
      cwd: process.cwd(),
      shell: true,
      timeout: 300_000,
      maxBuffer: 10 * 1024 * 1024,
    };

    try {
      await execFileAsync(
        "npx",
        ["tsx", "scripts/design/verify.ts", "--root", root, "--strict"],
        options,
      );
      await execFileAsync(
        "npx",
        [
          "tsx",
          "scripts/design/manifest.ts",
          "--root",
          root,
          "--entry",
          entry,
          "--page-id",
          pageId,
          "--out",
          ".workflow/design-manifest.json",
          "--screenshots",
          "--screenshot-dir",
          ".workflow/prototype-screenshots",
        ],
        options,
      );
    } catch (error: unknown) {
      const stdout = (error as { stdout?: string }).stdout ?? "";
      const stderr = (error as { stderr?: string }).stderr ?? "";
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Design manifest failed:\n${message}\n${stdout}\n${stderr}`.trim(), {
      cause: error,
    });
    }

    return { ...inputData, pageSpec };
  },
});
