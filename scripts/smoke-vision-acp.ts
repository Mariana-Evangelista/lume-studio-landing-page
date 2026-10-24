import "dotenv/config";
import { readFile } from "node:fs/promises";
import { createVisualAnalyzer, visualTreeSchema } from "../src/mastra/agents/visual-analyzer";
import z from "zod";

const img = await readFile("tests/fixtures/reference.png");


const PROMPT = `
You are a visual analyst. Analyze the attached landing page screenshot.
Use the vision tool to analyze the image at this path: ${img}

Return ONLY a JSON object matching this exact shape.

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
- "sections" MUST contain at least one entry for EACH distinct section visible in the screenshot (header, hero, about, services, projects, contact, footer).
- "elements" MUST list at least one element per section.
- Do NOT return empty arrays. An empty "sections" array is invalid.
- Use semantic section ids: hero, about, services, projects, contact, footer.
- "layout" must be one of: "single-column", "two-column", "grid", "stack".
- Do NOT describe colors or fonts.
- Return ONLY the JSON. No prose, no markdown fences.
`.trim();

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

const agent = createVisualAnalyzer();

async function tryAnalyze(extraPrompt = ""): Promise<unknown> {
  const res = await agent.generate({
    role: "user",
    content: [
      { type: "text", text: PROMPT + (extraPrompt ? `\n\n${extraPrompt}` : "") },
      { type: "image", image: img, mimeType: "image/png" },
    ],
  });

 const raw = extractJson(res.text);
  console.warn("Extracted JSON:", raw.slice(0, 120), "...");

  return JSON.parse(raw);
}

let parsed: unknown;
try {
  parsed = await tryAnalyze();
} catch (err) {
  console.warn("First attempt failed to parse:", (err as Error).message);
  throw err;
}

const result = visualTreeSchema.safeParse(parsed);

if (!result.success) {
  console.warn("Schema inválido. Tentando correção...");
  console.warn(JSON.stringify(z.treeifyError(result.error), null, 2));
  const correction = `
  Your previous response had empty "sections". This is invalid.

  You MUST return at least one section for EACH distinct area visible in the screenshot.
  Look at the screenshot again and list every visible section: header, hero, about, services, projects, contact, footer.

  Each section MUST have at least one element in "elements".

  Return the corrected JSON now. Do not return empty arrays.
  `.trim();

  const retry = await tryAnalyze(correction);
  const retryResult = visualTreeSchema.safeParse(retry);

  if (!retryResult.success) {
    console.error("The second attempt also failed:");
    console.error(JSON.stringify(z.treeifyError(retryResult.error), null, 2));
    process.exit(1);
  }

  console.warn("Valid VisualTree (after correction):");
  console.warn(JSON.stringify(retryResult.data, null, 2));
} else {
  console.warn("Valid VisualTree:");
  console.warn(JSON.stringify(result.data, null, 2));
}