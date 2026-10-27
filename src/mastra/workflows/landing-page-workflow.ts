import { createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { validateSpecStep } from "./steps/validate-spec-step";
import { createChangeStep } from "./steps/create-change-step";
import { parseTasksStep } from "./steps/parse-tasks-step";
import { taskWorkflow } from "./task-workflow";

export const landingPageWorkflow = createWorkflow({
  id: "landing-page-workflow",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),  
    changeId: z.string(),
    taskId: z.string(),
  }),
  outputSchema: z.array(
    z.object({
      runId: z.string(),
      taskId: z.string(),
      status: z.enum(["completed", "not-merged", "failed"]),
      commitSha: z.string().optional(),
    })
  ),
  retryConfig: {
    attempts: 2,      
    delay: 5000,      
  },
})
  .then(validateSpecStep)
  .then(createChangeStep)
  .then(parseTasksStep)
  .foreach(taskWorkflow, { concurrency: 1 })
  .commit();