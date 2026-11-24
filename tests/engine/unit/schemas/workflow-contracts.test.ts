import { describe, expect, it } from "vitest";
import {
  CopyFileSchema,
  DesignManifestSchema,
  DesignReportSchema,
  GateErrorSchema,
  HandoffSchema,
  TasksFileSchema,
} from "../../../../src/engine/schemas";
import copyExample from "../../fixtures/page-spec-v2/copy.example.json" with { type: "json" };
import designManifest from "../../fixtures/page-spec-v2/design-manifest.example.json" with { type: "json" };
import designReport from "../../fixtures/page-spec-v2/design-report.example.json" with { type: "json" };
import gateError from "../../fixtures/page-spec-v2/gate-error.example.json" with { type: "json" };
import handoff from "../../fixtures/page-spec-v2/handoff.example.json" with { type: "json" };
import tasks from "../../fixtures/page-spec-v2/tasks.example.json" with { type: "json" };

function task(id: string, dependsOn: string[] = []) {
  return {
    id,
    title: `Task ${id}`,
    description: `Do ${id}`,
    acceptance: ["Works"],
    dependsOn,
  };
}

describe("workflow contracts", () => {
  it("parses a copy file", () => {
    expect(CopyFileSchema.safeParse(copyExample).success).toBe(true);
  });

  it("rejects an empty copy file", () => {
    expect(CopyFileSchema.safeParse({}).success).toBe(false);
  });

  it("parses a design report summary", () => {
    const result = DesignReportSchema.safeParse({ ...designReport, qualityGateResult: "fail" });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.qualityGateResult).toBe("fail");
  });

  it("parses a design manifest", () => {
    const result = DesignManifestSchema.safeParse(designManifest);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.sections[0]?.id).toBe("hero");
    expect(result.data.viewports.map((viewport) => viewport.name)).toEqual([
      "desktop",
      "laptop",
      "tablet",
      "mobile",
    ]);
  });

  it("parses a task list", () => {
    const result = TasksFileSchema.safeParse(tasks);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.tasks[1]?.dependsOn).toEqual(["T1"]);
  });

  it("rejects duplicate task ids", () => {
    const result = TasksFileSchema.safeParse({
      changeId: "change",
      tasks: [task("A"), task("A")],
    });

    expect(result.success).toBe(false);
  });

  it("rejects missing dependencies", () => {
    const result = TasksFileSchema.safeParse({
      changeId: "change",
      tasks: [task("A", ["missing"])],
    });

    expect(result.success).toBe(false);
  });

  it("rejects dependency cycles", () => {
    const result = TasksFileSchema.safeParse({
      changeId: "change",
      tasks: [task("A", ["B"]), task("B", ["A"])],
    });

    expect(result.success).toBe(false);
  });

  it("parses a handoff", () => {
    const result = HandoffSchema.safeParse(handoff);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.status).toBe("done");
  });

  it("parses a gate error", () => {
    const result = GateErrorSchema.safeParse(gateError);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.gate).toBe("visual");
  });
});
