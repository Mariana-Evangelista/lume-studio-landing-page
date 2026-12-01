import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EngineFailureError } from "../../../src/engine/failures/failure";
import {
  describeMaterializationGaps,
  expectedPages,
  parsePageSpec,
} from "../../../scripts/design/materialize-worktree";
import {
  materializeFixtureSpec,
  writeBrandAssets,
  writeMaterializedOutputs,
} from "../fixtures/materialize";

const worktrees: string[] = [];

async function createWorktree(): Promise<string> {
  const worktree = await mkdtemp(join(tmpdir(), "materialize-worktree-"));
  worktrees.push(worktree);
  return worktree;
}

afterEach(async () => {
  await Promise.all(worktrees.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("worktree materialization gaps", () => {
  it("reports the missing generated files, config and brand assets", async () => {
    const worktree = await createWorktree();
    const gaps = await describeMaterializationGaps({
      worktreePath: worktree,
      pageSpec: materializeFixtureSpec(),
    });
    const joined = gaps.join("\n");

    expect(joined).toContain("src/static-data/site-content.ts is missing");
    expect(joined).toContain("src/static-data/pages.ts is missing");
    expect(joined).toContain("src/config/site.ts is missing");
    expect(joined).toContain('brand asset "public/favicon.svg" is missing');
  });

  it("returns no gaps when the worktree already matches the PageSpec", async () => {
    const worktree = await createWorktree();
    await writeMaterializedOutputs(worktree);
    await writeBrandAssets(worktree);

    const gaps = await describeMaterializationGaps({
      worktreePath: worktree,
      pageSpec: materializeFixtureSpec(),
    });

    expect(gaps).toEqual([]);
  });

  it("detects pages generated from a different PageSpec", async () => {
    const worktree = await createWorktree();
    await writeMaterializedOutputs(worktree);
    await writeBrandAssets(worktree);
    const spec = materializeFixtureSpec();
    spec.content = { sections: [{ id: "pricing", type: "pricing", order: 0 }], pages: [] };

    const gaps = await describeMaterializationGaps({ worktreePath: worktree, pageSpec: spec });

    expect(gaps.join("\n")).toContain('does not define section "pricing"');
  });

  it("reports declared local fonts that are not installed", async () => {
    const worktree = await createWorktree();
    await writeMaterializedOutputs(worktree);
    await writeBrandAssets(worktree);
    const spec = materializeFixtureSpec();
    spec.designReference = {
      ...(spec.designReference as Record<string, unknown>),
      fonts: [
        {
          family: "Fixture Sans",
          source: "local",
          files: ["public/fonts/fixture-sans/400-normal-0.woff2"],
        },
      ],
    };

    const gaps = await describeMaterializationGaps({ worktreePath: worktree, pageSpec: spec });

    expect(gaps.join("\n")).toContain(
      'declared font file "public/fonts/fixture-sans/400-normal-0.woff2" is missing',
    );
    expect(gaps.join("\n")).toContain("src/styles/global.css");
  });
});

describe("worktree materialization helpers", () => {
  it("derives the implicit landing page from content.sections", () => {
    const spec = parsePageSpec(materializeFixtureSpec());
    const pages = expectedPages(spec);

    expect(pages).toHaveLength(1);
    expect(pages[0]?.id).toBe("index");
    expect(pages[0]?.path).toBe("/");
    expect(pages[0]?.sections.map((section) => section.id)).toEqual(["hero"]);
  });

  it("rejects a PageSpec that does not match the schema", () => {
    expect(() => parsePageSpec({ schemaVersion: 1 })).toThrow(EngineFailureError);
  });
});
