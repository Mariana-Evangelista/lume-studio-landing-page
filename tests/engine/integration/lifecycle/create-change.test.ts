import { afterEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { restoreArchivedChange } from "../../../../src/engine/lifecycles/openspec-change";
import { createTempRepo, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];

afterEach(async () => {
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

const CHANGE_ID = "add-demo-landing";

async function archivedChange(root: string, name: string): Promise<string> {
  const path = join(root, "openspec", "changes", "archive", name);
  await mkdir(path, { recursive: true });
  await writeFile(
    join(path, "tasks.json"),
    `${JSON.stringify({ changeId: CHANGE_ID, tasks: [] }, null, 2)}\n`,
    "utf8",
  );
  await writeFile(join(path, "tasks.md"), "# Tasks\n", "utf8");
  return path;
}

describe("restoreArchivedChange", () => {
  it("moves an archived change back so a rerun reuses the plan", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    const changesRoot = join(temp.root, "openspec", "changes");
    const archived = await archivedChange(temp.root, `2026-01-01-${CHANGE_ID}`);
    const active = join(changesRoot, CHANGE_ID);

    const result = await restoreArchivedChange(CHANGE_ID, active, changesRoot);

    expect(result).toBe("moved");
    expect(existsSync(archived)).toBe(false);
    expect(existsSync(join(active, "tasks.json"))).toBe(true);

    const again = await restoreArchivedChange(CHANGE_ID, active, changesRoot);
    expect(again).toBeNull();
  });

  it("copies task files into an existing active change", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    const changesRoot = join(temp.root, "openspec", "changes");
    await archivedChange(temp.root, CHANGE_ID);
    const active = join(changesRoot, CHANGE_ID);
    await mkdir(active, { recursive: true });

    const result = await restoreArchivedChange(CHANGE_ID, active, changesRoot);

    expect(result).toBe("copied");
    expect(existsSync(join(active, "tasks.json"))).toBe(true);
    expect(existsSync(join(active, "tasks.md"))).toBe(true);
  });
});
