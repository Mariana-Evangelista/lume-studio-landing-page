import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  FINALIZE_STEPS,
  finalizeSite,
  type CommandRunner,
  type FinalizeCommand,
} from "../../../../src/engine/finalize/finalize";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true, maxRetries: 3 })),
  );
});

async function createFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "finalize-fixture-"));
  roots.push(root);

  const files: Record<string, string> = {
    "package.json": JSON.stringify({ name: "fixture-site" }),
    "src/pages/index.astro": "---\n---\n<html></html>\n",
    "page-spec.json": "{}",
    "src/engine/registry.ts": "export const registry = {};\n",
    "src/mastra/index.ts": "export {};\n",
    "openspec/config.yaml": "schema: spec-driven\n",
  };

  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }

  return root;
}

function recordingRunner(): { run: CommandRunner; calls: FinalizeCommand[]; cwds: string[] } {
  const calls: FinalizeCommand[] = [];
  const cwds: string[] = [];

  return {
    calls,
    cwds,
    run: async (command, options) => {
      calls.push(command);
      cwds.push(options.cwd);
      return { ok: true, exitCode: 0 };
    },
  };
}

describe("finalizeSite", () => {
  it("runs the product gates, freezes baselines, and keeps workflow files", async () => {
    const root = await createFixture();
    const runner = recordingRunner();

    const result = await finalizeSite({
      root,
      run: runner.run,
      log: () => undefined,
    });

    expect(result.success).toBe(true);
    expect(result.preserved).toBe(true);
    expect(runner.calls.map((call) => call.script)).toEqual(
      FINALIZE_STEPS.map((step) => step.script),
    );
    expect(runner.calls.map((call) => call.script)).toContain("test:e2e:visual:update");
    expect(runner.calls.map((call) => call.script)).toContain("check:code-quality");
    expect(runner.calls.map((call) => call.script)).toContain("format:check");
    expect(runner.calls.findIndex((call) => call.script === "build")).toBeLessThan(
      runner.calls.findIndex((call) => call.script === "test:e2e:visual:update"),
    );
    expect(runner.cwds.every((cwd) => cwd === root)).toBe(true);

    expect(result.readiness.success).toBe(true);
    expect(await readFile(join(root, "page-spec.json"), "utf8")).toBe("{}");
    expect(await readFile(join(root, "src/engine/registry.ts"), "utf8")).toContain("registry");
  });

  it("generates the design manifest before the motion gate when it is missing", async () => {
    const root = await createFixture();
    await mkdir(join(root, "prototype"), { recursive: true });
    await writeFile(join(root, "prototype/index.html"), "<html></html>\n", "utf8");
    const runner = recordingRunner();

    const result = await finalizeSite({ root, run: runner.run, log: () => undefined });

    const scripts = runner.calls.map((call) => call.script);
    expect(scripts[0]).toBe("design:manifest");
    expect(scripts.indexOf("design:manifest")).toBeLessThan(scripts.indexOf("check:motion"));
    expect(result.steps[0]).toMatchObject({ script: "design:manifest", ok: true, skipped: false });
    expect(result.success).toBe(true);
  });

  it("stops on the first failing gate and reports it", async () => {
    const root = await createFixture();
    const runner = recordingRunner();

    const result = await finalizeSite({
      root,
      log: () => undefined,
      run: async (command, options) => {
        if (command.script === "build") {
          return { ok: false, exitCode: 2 };
        }
        return runner.run(command, options);
      },
    });

    expect(result.success).toBe(false);
    expect(result.errors.join(" ")).toContain("build failed");
    expect(result.steps.map((step) => step.script)).toEqual(["lint", "typecheck", "build"]);
    expect(runner.calls.map((call) => call.script)).not.toContain("test:e2e");
  });

  it("skips all gates with --skip-gates but still validates readiness", async () => {
    const root = await createFixture();
    const runner = recordingRunner();

    const result = await finalizeSite({
      root,
      skipGates: true,
      run: runner.run,
      log: () => undefined,
    });

    expect(result.success).toBe(true);
    expect(runner.calls).toEqual([]);
    expect(result.steps.every((step) => step.skipped)).toBe(true);
    expect(result.readiness.success).toBe(true);
  });

  it("can skip baseline freezing", async () => {
    const root = await createFixture();
    const runner = recordingRunner();

    await finalizeSite({
      root,
      updateBaselines: false,
      run: runner.run,
      log: () => undefined,
    });

    expect(runner.calls.map((call) => call.script)).not.toContain("test:e2e:visual:update");
  });

  it("fails when product code still depends on the workflow", async () => {
    const root = await createFixture();
    await writeFile(
      join(root, "src", "pages", "index.astro"),
      '---\nimport { registry } from "../engine/registry";\n---\n<html></html>\n',
      "utf8",
    );

    const result = await finalizeSite({
      root,
      skipGates: true,
      log: () => undefined,
    });

    expect(result.success).toBe(false);
    expect(result.readiness.success).toBe(false);
    expect(result.errors.join(" ")).toContain("check:eject-ready");
  });
});
