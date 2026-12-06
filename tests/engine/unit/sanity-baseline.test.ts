import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { syncSanityBaseline, resolveSeedInvocation } from "../../../src/engine/sanity/baseline-sync";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createProject(
  options: {
    sanity?: boolean;
    script?: boolean;
    media?: boolean;
  } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "sanity-baseline-"));
  roots.push(root);

  await writeFile(
    join(root, "page-spec.json"),
    JSON.stringify({
      integrations: options.sanity === false ? {} : { sanity: { publicContent: "code" } },
    }),
  );
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      scripts:
        options.script === false
          ? {}
          : {
              "sanity:seed": "node seed.mjs",
              ...(options.media ? { "sanity:media": "node media.mjs" } : {}),
            },
    }),
  );

  return root;
}

const ENV = { SANITY_WRITE_TOKEN: "token", SANITY_DATASET: "develop" };

describe("syncSanityBaseline", () => {
  it("runs npm through the shell on Windows so npm.cmd can spawn", () => {
    expect(resolveSeedInvocation("win32")).toEqual({ command: "npm.cmd", shell: true });
    expect(resolveSeedInvocation("linux")).toEqual({ command: "npm", shell: false });
  });

  it("runs only the seed script for a Sanity project", async () => {
    const root = await createProject({ media: true });
    const calls: Array<{ args: string[]; cwd: string }> = [];

    const result = await syncSanityBaseline({
      repoRoot: root,
      env: ENV,
      executor: async (_command, args, options) => {
        calls.push({ args, cwd: options.cwd });
      },
      log: () => undefined,
    });

    expect(result).toEqual({ synced: true, command: "npm run sanity:seed" });
    expect(calls).toEqual([{ args: ["run", "sanity:seed"], cwd: root }]);
  });

  it("skips projects without the Sanity integration", async () => {
    const root = await createProject({ sanity: false });
    const result = await syncSanityBaseline({ repoRoot: root, env: ENV, log: () => undefined });

    expect(result).toMatchObject({ synced: false, reason: "no-sanity" });
  });

  it("skips projects without the seed script", async () => {
    const root = await createProject({ script: false });
    const result = await syncSanityBaseline({ repoRoot: root, env: ENV, log: () => undefined });

    expect(result).toMatchObject({ synced: false, reason: "no-seed-script" });
  });

  it("skips when the write token or dataset is missing", async () => {
    const root = await createProject();
    const noToken = await syncSanityBaseline({
      repoRoot: root,
      env: { SANITY_DATASET: "develop" },
      log: () => undefined,
    });
    const noDataset = await syncSanityBaseline({
      repoRoot: root,
      env: { SANITY_WRITE_TOKEN: "token" },
      log: () => undefined,
    });

    expect(noToken).toMatchObject({ synced: false, reason: "no-write-token" });
    expect(noDataset).toMatchObject({ synced: false, reason: "no-dataset" });
  });

  it("reports a seed failure without throwing", async () => {
    const root = await createProject();

    const result = await syncSanityBaseline({
      repoRoot: root,
      env: ENV,
      executor: async () => {
        throw new Error("network down");
      },
      log: () => undefined,
    });

    expect(result).toMatchObject({ synced: false, reason: "failed" });
  });
});
