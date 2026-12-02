import { z } from "zod";

export const WorkflowAgentIdSchema = z.enum([
  "astro-builder",
  "sanity-integrator",
  "seo-auditor",
  "qa-reviewer",
  "cro-auditor",
  "architecture-reviewer",
  "remediation-engineer",
]);

export const WorkflowTaskStatusSchema = z.enum([
  "pending",
  "in_progress",
  "done",
  "blocked",
]);

export const WorkflowTaskFilesSchema = z.object({
  owned: z.array(z.string().min(1)).default([]),
  readOnly: z.array(z.string().min(1)).default([]),
});

export const WorkflowTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  agent: WorkflowAgentIdSchema.default("astro-builder"),
  pageId: z.string().min(1).optional(),
  sectionId: z.string().min(1).optional(),
  files: WorkflowTaskFilesSchema.default({ owned: [], readOnly: [] }),
  acceptance: z.array(z.string().min(1)).min(1),
  behaviors: z.array(z.string().min(1)).default([]),
  skills: z.array(z.string().min(1)).default([]),
  quality: z.array(z.string().min(1)).optional(),
  dependsOn: z.array(z.string().min(1)).default([]),
  reportOnly: z.boolean().optional(),
  allowEmpty: z.boolean().optional(),
  status: WorkflowTaskStatusSchema.default("pending"),
});

export const TasksFileSchema = z
  .object({
    changeId: z.string().min(1),
    tasks: z.array(WorkflowTaskSchema).min(1),
  })
  .superRefine((value, ctx) => {
    const ids = new Set<string>();
    for (const [index, task] of value.tasks.entries()) {
      if (ids.has(task.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks", index, "id"],
          message: `Duplicate task id "${task.id}".`,
        });
      }
      ids.add(task.id);
      if (task.dependsOn.includes(task.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks", index, "dependsOn"],
          message: `Task "${task.id}" cannot depend on itself.`,
        });
      }
    }

    for (const [index, task] of value.tasks.entries()) {
      for (const dependency of task.dependsOn) {
        if (!ids.has(dependency)) {
          ctx.addIssue({
            code: "custom",
            path: ["tasks", index, "dependsOn"],
            message: `Task "${task.id}" depends on unknown task "${dependency}".`,
          });
        }
      }
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const byId = new Map(value.tasks.map((task) => [task.id, task]));

    const visit = (id: string): boolean => {
      if (visiting.has(id)) {
        return true;
      }
      if (visited.has(id)) {
        return false;
      }

      visiting.add(id);
      const task = byId.get(id);
      if (task) {
        for (const dependency of task.dependsOn) {
          if (visit(dependency)) {
            return true;
          }
        }
      }
      visiting.delete(id);
      visited.add(id);
      return false;
    };

    for (const task of value.tasks) {
      if (visit(task.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks"],
          message: `Task dependency cycle detected at "${task.id}".`,
        });
        break;
      }
    }
  });

export type WorkflowAgentId = z.infer<typeof WorkflowAgentIdSchema>;
export type WorkflowTaskStatus = z.infer<typeof WorkflowTaskStatusSchema>;
export type WorkflowTask = z.infer<typeof WorkflowTaskSchema>;
export type TasksFile = z.infer<typeof TasksFileSchema>;
