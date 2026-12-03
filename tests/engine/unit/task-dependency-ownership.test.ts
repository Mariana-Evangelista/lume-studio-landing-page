import { describe, expect, it } from "vitest";
import { taskOwnsDependencyFiles } from "../../../src/mastra/workflows/steps/task-dependency-ownership";

const tasks = {
  tasks: [
    { id: "01-foundation", files: { owned: ["src/layouts/Default.astro"] } },
    { id: "14-sanity-foundation", files: { owned: ["package.json", "package-lock.json"] } },
    { id: "23-remediation", files: { owned: ["src/components/sections/hero/index.astro"] } },
  ],
};

describe("task dependency ownership", () => {
  it("detects a task that owns the dependency files", () => {
    expect(taskOwnsDependencyFiles(tasks, "14-sanity-foundation")).toBe(true);
  });

  it("does not treat a section task as a dependency owner", () => {
    expect(taskOwnsDependencyFiles(tasks, "01-foundation")).toBe(false);
  });

  it("detects dependency files declared with Windows separators", () => {
    const windowsTasks = {
      tasks: [{ id: "task", files: { owned: ["package.json", "package-lock.json"] } }],
    };

    expect(taskOwnsDependencyFiles(windowsTasks, "task")).toBe(true);
  });

  it("returns false for an unknown task", () => {
    expect(taskOwnsDependencyFiles(tasks, "99-missing")).toBe(false);
  });
});
