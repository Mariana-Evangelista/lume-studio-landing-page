import { createStep } from "@mastra/core/workflows";
import { promisify } from "node:util";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  createSpecPlanner,
  specTasksResponseSchema,
} from "../../agents/spec-planner";

import { exec } from "node:child_process";
const execAsync = promisify(exec);

function extractJson(text: string): string {
  const trimmed = text.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`No JSON in the spec-planner response: ${text.slice(0, 200)}`);
  }
  return withoutFences.slice(start, end + 1);
}

function normalizeSpecTasks(rawJson: unknown): unknown {
  if (!rawJson || typeof rawJson !== "object" || !Array.isArray((rawJson as Record<string, unknown>).tasks)) return rawJson;

  const normalizedTasks = ((rawJson as Record<string, unknown>).tasks as unknown[]).map((task: unknown) => {
    if (!task || typeof task !== "object" || Array.isArray(task)) return task;

    const normalizedTask = { ...task } as Record<string, unknown>;
    if (typeof normalizedTask.acceptance === "string") {
      normalizedTask.acceptance = normalizedTask.acceptance.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    }
    if (typeof normalizedTask.files === "string") {
      normalizedTask.files = normalizedTask.files.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    }
    return normalizedTask;
  });

  return { ...rawJson, tasks: normalizedTasks };
}


export const createChangeStep = createStep({
  id: "create-change",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  retries: 2,
  execute: async ({ inputData }) => {
    const changeId = `add-${inputData.projectId}-landing`;

    try {
      await execAsync(`openspec new change ${changeId}`, {
      cwd: process.cwd(),
    });
    } catch (err) {
      if ((err as Error).message.includes("already exists")) {
        console.warn(`Change ${changeId} already exists, continuing...`);
      } else {
        throw err;
      }
    }

    const specPlanner = createSpecPlanner();

    const prompt = `
    Return ONLY valid JSON. No prose, no markdown fences, no explanations.

    JSON schema:
    ${JSON.stringify(z.toJSONSchema(specTasksResponseSchema), null, 2)}

    CRITICAL FORMAT RULES for the tasks array:
    - Each task MUST be a single line in the format: "- [ ] X.Y Description"
    - X.Y is a numbered hierarchy (e.g., 1.1, 1.2, 2.1).
    - Do NOT use headings like "## 1. Setup" followed by plain bullets.
    - The checkbox "- [ ]" is REQUIRED for every task.

    Task:
    Given a PageSpec JSON, produce a minimal, reviewable list of tasks.

    Rules:
    - Each task must be small enough to produce one reviewable PR.
    - Group by vertical slice (hero, social proof, FAQ, form), not by layer.
    - Do NOT mix theme foundation, hero, form, and SEO in the same task.

    PageSpec:
    ${JSON.stringify(inputData.pageSpec, null, 2)}
    `.trim();

    const response = await specPlanner.generate(prompt);
    const raw = extractJson(response.text);

    const parsedRaw = JSON.parse(raw);
    const normalized = normalizeSpecTasks(parsedRaw);

    const parsed = specTasksResponseSchema.parse(normalized);
    const tasks = parsed.tasks;

    if (tasks.length === 0) {
      throw new Error("spec-planner did not generate any tasks.");
    }

    const changeDir = join(process.cwd(), "openspec", "changes", changeId);
    await mkdir(changeDir, { recursive: true });

    const tasksMd = [
      `# Tasks for ${changeId}`,
      "",
      ...tasks.map((t) =>
        [
          `## ${t.id} — ${t.title}`,
          "",
          t.description,
          "",
          `**Files:** ${t.files.join(", ")}`,
          "",
          `**Acceptance:**`,
          ...t.acceptance.map((a) => `- ${a}`),
          "",
        ].join("\n"),
      ),
    ].join("\n");

    await writeFile(join(changeDir, "tasks.md"), tasksMd, "utf-8");

    return {
      runId: inputData.runId,
      pageSpec: inputData.pageSpec,
      projectId: inputData.projectId,
      changeId,
      taskId: tasks[0].id,
    };
  },
});