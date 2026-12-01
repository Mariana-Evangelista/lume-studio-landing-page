import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PageSpecV2Schema } from "../../../../src/engine/schemas";
import {
  planDesignManifests,
  prototypeFingerprint,
} from "../../../../src/mastra/workflows/steps/design-manifest-plan";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const PROTOTYPE = join(__dirname, "../../fixtures/prototype");
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createPrototypeRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "prototype-fingerprint-"));
  directories.push(root);
  await cp(PROTOTYPE, join(root, "prototype"), { recursive: true });
  return join(root, "prototype");
}

describe("prototypeFingerprint", () => {
  it("is stable for an unchanged prototype", async () => {
    const root = await createPrototypeRoot();
    const spec = PageSpecV2Schema.parse(single);
    const targets = planDesignManifests(spec);

    const first = await prototypeFingerprint({ spec, root, targets });
    const second = await prototypeFingerprint({ spec, root, targets });

    expect(second).toBe(first);
  });

  it("changes when the prototype copy changes", async () => {
    const root = await createPrototypeRoot();
    const spec = PageSpecV2Schema.parse(single);
    const targets = planDesignManifests(spec);
    const before = await prototypeFingerprint({ spec, root, targets });

    const copyPath = join(root, "copy.json");
    await writeFile(copyPath, `${await readFile(copyPath, "utf8")}\n`, "utf8");

    const after = await prototypeFingerprint({ spec, root, targets });
    expect(after).not.toBe(before);
  });

  it("changes when the section mapping changes", async () => {
    const root = await createPrototypeRoot();
    const spec = PageSpecV2Schema.parse(single);
    const targets = planDesignManifests(spec);
    const before = await prototypeFingerprint({ spec, root, targets });

    const changed = PageSpecV2Schema.parse({
      ...single,
      content: {
        ...single.content,
        sections: single.content.sections.map((section, index) =>
          index === 0 ? { ...section, id: `${section.id}-renamed` } : section,
        ),
      },
    });

    const after = await prototypeFingerprint({ spec: changed, root, targets });
    expect(after).not.toBe(before);
  });
});
