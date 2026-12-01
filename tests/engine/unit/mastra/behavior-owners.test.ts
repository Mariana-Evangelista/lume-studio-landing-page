import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import {
  behaviorTargetAttributes,
  prototypeSectionChunks,
  readPrototypeBehaviorOwners,
} from "../../../../src/engine/planner/behavior-owners";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const roots: string[] = [];

const PROTOTYPE_HTML = `<!doctype html>
<html>
  <body>
    <header data-section="header">
      <button data-drop-toggle>Menu</button>
      <a href="https://tally.so/r/1WVXyO">Book</a>
    </header>
    <section data-section="hero">
      <button data-video-ctrl>Pause</button>
    </section>
    <section data-section="faq">
      <button data-faq-btn>Question</button>
    </section>
  </body>
</html>
`;

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

function specWithBehaviors(behaviors: PageSpecV2["behaviors"]): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));
  return {
    ...normalized.data,
    behaviors,
    content: {
      ...normalized.data.content,
      sections: [
        { id: "header", type: "header", order: 0, responsive: {} },
        { id: "hero", type: "hero", order: 1, responsive: {} },
        { id: "faq", type: "faq", order: 2, responsive: {} },
      ],
    },
  };
}

async function prototypeRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "behavior-owners-"));
  roots.push(root);
  await mkdir(join(root, "prototype"), { recursive: true });
  await writeFile(join(root, "prototype", "index.html"), PROTOTYPE_HTML, "utf8");
  return root;
}

describe("behaviorTargetAttributes", () => {
  it("keeps the specific interaction attribute and ignores structural ones", () => {
    expect(behaviorTargetAttributes("[data-drop-toggle]")).toEqual(["data-drop-toggle"]);
    expect(behaviorTargetAttributes('a[href="https://tally.so/r/1WVXyO"]')).toEqual([]);
    expect(behaviorTargetAttributes('[data-section="hero"] [data-reveal]')).toEqual([]);
    expect(behaviorTargetAttributes('[data-device="desktop"] [data-drop-toggle]')).toEqual([
      "data-drop-toggle",
    ]);
  });
});

describe("prototypeSectionChunks", () => {
  it("splits the prototype into the declared sections", () => {
    const chunks = prototypeSectionChunks(PROTOTYPE_HTML, ["header", "hero", "faq"]);

    expect([...chunks.keys()]).toEqual(["header", "hero", "faq"]);
    expect(chunks.get("header")).toContain("data-drop-toggle");
    expect(chunks.get("hero")).toContain("data-video-ctrl");
  });
});

describe("readPrototypeBehaviorOwners", () => {
  it("maps behaviors to the section that contains their target markup", async () => {
    const root = await prototypeRoot();
    const spec = specWithBehaviors([
      {
        id: "about-dropdown",
        trigger: "click",
        target: "[data-drop-toggle]",
        action: "toggle",
        expectedResult: "The menu opens.",
      },
      {
        id: "faq-accordion",
        trigger: "click",
        target: "[data-faq-btn]",
        action: "toggle",
        expectedResult: "The answer opens.",
      },
      {
        id: "external-link-tally",
        trigger: "click",
        target: 'a[href="https://tally.so/r/1WVXyO"]',
        action: "open",
        expectedResult: "The link opens in a new tab.",
      },
    ]);

    const owners = await readPrototypeBehaviorOwners({ spec, root });

    expect(owners["about-dropdown"]).toEqual({ pageId: "index", sectionId: "header" });
    expect(owners["faq-accordion"]).toEqual({ pageId: "index", sectionId: "faq" });
    expect(owners["external-link-tally"]).toBeUndefined();
  });
});
