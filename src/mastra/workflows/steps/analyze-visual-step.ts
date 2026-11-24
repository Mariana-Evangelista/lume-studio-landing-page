import { createStep } from "@mastra/core/workflows";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import sharp from "sharp";
import {
  createVisualAnalyzer,
  visualTreeSchema,
} from "../../agents/visual-analyzer";
import type { PageSpec } from "../../../engine/schemas";
import { createHash } from "node:crypto";
import { VisualCacheRepository } from "../../../engine/persistence/visual-cache-repository";

export const analyzeVisualStep = createStep({
  id: "analyze-visual",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema,
  }),
  retries: 3,
  execute: async ({ inputData }) => {
    const pageSpec = inputData.pageSpec as PageSpec

    if (
      (pageSpec as unknown as { designReference?: { type?: string } }).designReference?.type ===
      "prototype"
    ) {
      return {
        ...inputData,
        visualTree: {
          viewport: { width: 1440, height: 1024 },
          sections: [
            {
              id: "prototype",
              layout: "single-column" as const,
              elements: ["design-manifest"],
              constraints: [],
            },
          ],
          constraints: [],
        },
      };
    }

    const targetPage = inputData.pageId
      ? (pageSpec.content.pages ?? []).find((page) => page.id === inputData.pageId)
      : undefined;

    const userSections = [
      ...new Set([
        ...pageSpec.content.sections.map((section) => section.id),
        ...(pageSpec.content.pages ?? []).flatMap((page) =>
          page.sections.map((section) => `${page.id}.${section.id}`),
        ),
      ]),
    ];

    const PROMPT_TEXT = `
    You are a visual analyst. Analyze the attached landing page screenshot using vision tool.

    Target page: ${inputData.pageId ?? "single-page"} (${targetPage?.path ?? "/"}).

    CRITICAL: The user has defined these exact section IDs: ${JSON.stringify(userSections)}.
    You MUST use these exact IDs in your "sections" array. Map what you see to these IDs.
    If a visible section does not match any user ID, ignore it.

    Return ONLY a JSON object matching this exact shape.

    {
      "viewport": { "width": 1440, "height": 1024 },
      "sections": [
        {
          "id": "hero",
          "layout": "two-column",
          "elements": ["headline", "subtitle", "primary-cta", "hero-image"],
          "constraints": ["primary CTA above the fold"]
        }
      ],
      "constraints": ["hero image aligned right"]
    }

    REQUIREMENTS:
    - "sections" MUST contain at least one entry for EACH distinct section visible in the screenshot (header, hero, about, services, projects, contact, footer).
    - "elements" MUST list at least one element per section.
    - Do NOT return empty arrays. An empty "sections" array is invalid.
    - Use semantic section ids: hero, about, services, projects, contact, footer.
    - "layout" must be one of: "single-column", "two-column", "grid", "stack".
    - Do NOT describe colors or fonts.
    - Return ONLY the JSON. No prose, no markdown fences.
    `.trim();

    const imagePath = pageSpec.visualReference?.imagePath;
    if (!imagePath) {
      throw new Error("PageSpec does not have visualReference.imagePath.");
    }

    const absolutePath = join(inputData.worktreePath, imagePath);
    const imgBuffer = await readFile(absolutePath);

    const resizedBuffer = await sharp(imgBuffer)
      .resize({ width: 1440, withoutEnlargement: true })
      .png({ quality: 80 })
      .toBuffer();

    const hash = createHash("sha256").update(resizedBuffer).digest("hex");
    const cache = new VisualCacheRepository();

    const cached = cache.get(hash);
    if (cached) {
      console.warn("⚡ [analyze-visual] Cache hit! Using saved VisualTree.");
      const visualTree = visualTreeSchema.parse(JSON.parse(cached));
      return { ...inputData, visualTree };
    }

    function extractJson(text: string): string {
      const trimmed = text.trim();

      const withoutFences = trimmed
        .replace(/^```(?:json)?\n?/i, "")
        .replace(/\n?```$/i, "")
        .trim();

      const start = withoutFences.indexOf("{");
      const end = withoutFences.lastIndexOf("}");

      if (start === -1 || end === -1 || end < start) {
        throw new Error(
          `No JSON object found in the response. Raw text: ${text.slice(0, 200)}`,
        );
      }

      return withoutFences.slice(start, end + 1);
    }

    const visualAnalyzer = createVisualAnalyzer();

    async function tryAnalyze(extraPrompt = "") {

      const res = await visualAnalyzer.generate({
        role: "user",
        content: [
          {
            type: "text" as const,
            text: extraPrompt ? `${PROMPT_TEXT}\n\n${extraPrompt}` : PROMPT_TEXT,
          },
          {
            type: "image" as const,
            image: resizedBuffer,
            mimeType: "image/png"
          },
        ],
      });

      const raw = extractJson(res.text);
      console.warn("Extracted JSON:", raw.slice(0, 200), "...");

      return JSON.parse(raw);
    }

    let parsed: unknown;
    try {
      parsed = await tryAnalyze();
    } catch (err) {
      throw new Error(
        `visual-analyzer returned invalid JSON on the first attempt: ${(err as Error).message}`,
        { cause: err },
      );
    }

    const first = visualTreeSchema.safeParse(parsed);
    if (first.success) {
      cache.set(hash, JSON.stringify(first.data));
      cache.close();

      return { ...inputData, visualTree: first.data };
    }

    const correction = `
      Your previous response did NOT match the required schema.
      Errors:
      ${JSON.stringify(z.treeifyError(first.error), null, 2)}

      Return ONLY a JSON object with "viewport", "sections", and "constraints".
      You MUST include at least one section for EACH distinct area visible in the screenshot.
      You MUST include at least one element in each section's "elements" array.
      Do NOT return empty arrays. Do NOT return a DOM tree.
      `.trim();

    const retry = await tryAnalyze(correction);
    const second = visualTreeSchema.safeParse(retry);

    if (!second.success) {
      cache.close();
      throw new Error(
        `visual-analyzer failed after fix. Errors: ${JSON.stringify(z.treeifyError(second.error), null, 2)}`,
      );
    }

    cache.set(hash, JSON.stringify(second.data));
    cache.close();
    return { ...inputData, visualTree: second.data };
  },
});