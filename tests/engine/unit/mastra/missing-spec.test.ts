import { describe, expect, it } from "vitest";
import { partitionMissingSpec } from "../../../../src/engine/handoff/missing-spec";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import type { PageSpecV2, WorkflowTask } from "../../../../src/engine/schemas";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

function spec(): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

function task(overrides: Partial<WorkflowTask> = {}): WorkflowTask {
  return {
    id: "02-hero",
    title: "Hero",
    description: "Build the hero.",
    agent: "astro-builder",
    pageId: "index",
    sectionId: "hero",
    files: { owned: ["src/components/sections/hero/**"], readOnly: [] },
    acceptance: ["hero"],
    behaviors: [],
    skills: [],
    dependsOn: [],
    status: "in_progress",
    ...overrides,
  };
}

describe("partitionMissingSpec", () => {
  it("keeps a missing item for the current section as a blocker", () => {
    const result = partitionMissingSpec(
      task(),
      ["hero copyKey pages.index.sections.hero is missing from copy.json"],
      spec(),
    );

    expect(result.blockers).toHaveLength(1);
    expect(result.deferred).toEqual([]);
  });

  it("moves a later-section gap to deviations", () => {
    const result = partitionMissingSpec(
      task(),
      ["features copyKey pages.index.sections.features is missing from copy.json"],
      spec(),
    );

    expect(result.blockers).toEqual([]);
    expect(result.deferred).toHaveLength(1);
  });

  it("defers an implicit landing page note", () => {
    const header = task({ id: "02-header", sectionId: "header" });
    const result = partitionMissingSpec(
      header,
      [
        'page-spec.json has no content.pages entry for the task page "index"; the landing page uses content.sections and the visual gate resolves it.',
      ],
      spec(),
    );

    expect(result.blockers).toEqual([]);
    expect(result.deferred).toHaveLength(1);
  });

  it("keeps SEO, OG, icon and 404 gaps out of the foundation blockers", () => {
    const foundation = task({
      id: "01-foundation",
      sectionId: "global",
      files: { owned: ["src/layouts/**"], readOnly: [] },
    });

    const result = partitionMissingSpec(
      foundation,
      ["The og image and favicon are missing.", "The 404 page is not implemented yet."],
      spec(),
    );

    expect(result.blockers).toEqual([]);
    expect(result.deferred).toHaveLength(2);
  });

  it("treats an unrecognized gap as a blocker", () => {
    const result = partitionMissingSpec(task(), ["The brand color is undefined."], spec());

    expect(result.blockers).toEqual(["The brand color is undefined."]);
  });
});
