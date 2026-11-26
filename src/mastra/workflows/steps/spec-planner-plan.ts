import type { PageSpecV2, TasksFile } from "../../../engine/schemas";
import { buildTaskPlan } from "../../../engine/planner/task-plan";

export async function planTasks(spec: PageSpecV2, changeId: string): Promise<TasksFile> {
  return buildTaskPlan(spec, changeId);
}
