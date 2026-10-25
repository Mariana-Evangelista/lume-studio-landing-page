import { createStep } from "@mastra/core/workflows";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  createVisualAnalyzer,
  visualTreeSchema,
} from "../../agents/visual-analyzer";

const PROMPT_TEXT = `
  You are a visual analyst. Use the MCP vision tool to analyze the image at the absolute path provided below.

  Then, return ONLY a JSON object matching this exact shape.

  {
    "viewport": { "width": 1440, "height": 900 },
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
  - "sections" MUST contain at least one entry for EACH distinct section visible in the screenshot.
  - "elements" MUST list at least one element per section.
  - Do NOT return empty arrays. An empty "sections" array is invalid.
  - Use semantic section ids: header, hero, about, services, projects, contact, footer.
  - "layout" must be one of: "single-column", "two-column", "grid", "stack".
  - Do NOT include any text before or after the JSON. Start with '{' and end with '}'.
  - Do NOT describe colors or fonts.
  - Return ONLY the JSON. No prose, no markdown fences.
  `.trim();

export const analyzeVisualStep = createStep({
  id: "analyze-visual",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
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
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema,
  }),
  execute: async ({ inputData }) => {
    const pageSpec = inputData.pageSpec as {
      visualReference?: { imagePath?: string };
    };

    const imagePath = pageSpec.visualReference?.imagePath;
    if (!imagePath) {
      throw new Error("PageSpec does not have visualReference.imagePath.");
    }

    const absolutePath = join(inputData.worktreePath, imagePath);
    const imageBuffer = await readFile(absolutePath);
    const base64 = imageBuffer.toString("base64");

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
      const res = await visualAnalyzer.generate([
        {
          role: "user",
          content: [
            {
              type: "text" as const,
              text: extraPrompt ? `${PROMPT_TEXT}\n\n${extraPrompt}` : PROMPT_TEXT,
            },
            {
              type: "image" as const,
              image: base64,
              mimeType: "image/png"
            },
          ],
        },
      ]);

      const raw = extractJson(res.text);;
      console.warn("Extracted JSON:", raw.slice(0, 200), "...");

      return JSON.parse(raw) as unknown;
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
      throw new Error(
        `visual-analyzer failed after fix. Errors: ${JSON.stringify(z.treeifyError(second.error), null, 2)}`,
      );
    }

    return { ...inputData, visualTree: second.data };
  },
});