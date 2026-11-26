import { describe, expect, it } from "vitest";
import { TasksFileSchema, type TasksFile } from "../../../../src/engine/schemas";
import { nextTask } from "../../../../src/mastra/workflows/tasks";

function tasks(value: unknown): TasksFile {
  return TasksFileSchema.parse(value);
}

function task(id: string, dependsOn: string[] = [], status = "pending") {
  return {
    id,
    title: id,
    description: id,
    acceptance: ["done"],
    dependsOn,
    status,
  };
}

describe("nextTask", () => {
  it("resumes an in-progress task first", () => {
    const file = tasks({
      changeId: "change",
      tasks: [
        task("foundation", [], "done"),
        task("hero", ["foundation"], "in_progress"),
        task("seo", ["foundation"]),
      ],
    });

    expect(nextTask(file)?.task.id).toBe("hero");
  });

  it("only returns a pending task whose dependencies are done", () => {
    const file = tasks({
      changeId: "change",
      tasks: [task("foundation"), task("hero", ["foundation"])],
    });

    expect(nextTask(file)?.task.id).toBe("foundation");
  });

  it("throws when pending tasks wait on unfinished dependencies", () => {
    const file = tasks({
      changeId: "change",
      tasks: [task("foundation", [], "blocked"), task("hero", ["foundation"])],
    });

    expect(() => nextTask(file)).toThrow(/hero waits for foundation/);
  });

  it("throws when the plan is blocked", () => {
    const file = tasks({
      changeId: "change",
      tasks: [task("foundation", [], "blocked")],
    });

    expect(() => nextTask(file)).toThrow(/Task plan is blocked: foundation/);
  });
});
