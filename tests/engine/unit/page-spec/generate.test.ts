import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PageSpecGeneratorError } from "../../../../scripts/page-spec/errors";
import {
  runPageSpecGeneration,
  type PageSpecGenerationOptions,
} from "../../../../scripts/page-spec/run";
import { VALID_RULES } from "./valid-rules";

const PROTOTYPE_ROOT = join(process.cwd(), "tests", "engine", "fixtures", "prototype");
const VALID_SPEC = JSON.parse(
  await readFile(
    join(process.cwd(), "tests", "engine", "fixtures", "page-spec-v2", "valid-single-locale.json"),
    "utf8",
  ),
);

const RULES = VALID_RULES;

const workspaces: string[] = [];

afterEach(async () => {
  await Promise.all(
    workspaces.splice(0).map((workspace) => rm(workspace, { recursive: true, force: true })),
  );
});

async function createWorkspace(rules: string | undefined = RULES): Promise<string> {
  const workspace = await mkdtemp(join(tmpdir(), "page-spec-generator-"));
  workspaces.push(workspace);

  if (rules !== undefined) {
    await writeFile(join(workspace, "rules.md"), rules, "utf8");
  }

  return workspace;
}

function optionsFor(
  workspace: string,
  requestSpec: PageSpecGenerationOptions["requestSpec"],
  overrides: Partial<PageSpecGenerationOptions> = {},
): PageSpecGenerationOptions {
  return {
    prototypeRoot: PROTOTYPE_ROOT,
    rulesPath: join(workspace, "rules.md"),
    outputPath: join(workspace, "page-spec.json"),
    cwd: workspace,
    requestSpec,
    ...overrides,
  };
}

function codeOf(error: unknown): string | undefined {
  return error instanceof PageSpecGeneratorError ? error.code : undefined;
}

describe("runPageSpecGeneration", () => {
  it("writes a validated PageSpec with the schema reference", async () => {
    const workspace = await createWorkspace();
    let receivedPrompt = "";
    const requestSpec = vi.fn(async (prompt: string) => {
      receivedPrompt = prompt;
      return JSON.stringify(VALID_SPEC);
    });

    const result = await runPageSpecGeneration(optionsFor(workspace, requestSpec));

    expect(result.written).toBe(true);
    expect(requestSpec).toHaveBeenCalledTimes(1);
    expect(receivedPrompt).toContain("- id: acme-saas");

    const written = JSON.parse(await readFile(result.outputPath, "utf8"));
    expect(written.$schema).toBe("./page-spec.schema.json");
    expect(written.schemaVersion).toBe(2);
    expect(written.project.id).toBe("acme-saas");
  });

  it("adds template default 404 content when the workspace has a 404 page", async () => {
    const workspace = await createWorkspace();
    await mkdir(join(workspace, "src/pages"), { recursive: true });
    await writeFile(join(workspace, "src/pages/404.astro"), "");
    const requestSpec = vi.fn(async () => JSON.stringify(VALID_SPEC));

    const result = await runPageSpecGeneration(optionsFor(workspace, requestSpec));
    const written = JSON.parse(await readFile(result.outputPath, "utf8"));

    expect(written.notFound.copy.en).toEqual({
      title: "Page not found",
      description: "The page you are looking for does not exist or has moved.",
      backHome: "Back to home",
    });
  });

  it("refuses an existing file when overwrite is not confirmed", async () => {
    const workspace = await createWorkspace();
    const outputPath = join(workspace, "page-spec.json");
    await writeFile(outputPath, "sentinel", "utf8");
    const requestSpec = vi.fn(async () => JSON.stringify(VALID_SPEC));

    await expect(runPageSpecGeneration(optionsFor(workspace, requestSpec))).rejects.toMatchObject({
      code: "output_exists",
    });
    expect(requestSpec).not.toHaveBeenCalled();
    expect(await readFile(outputPath, "utf8")).toBe("sentinel");
  });

  it("overwrites an existing file when overwrite is confirmed", async () => {
    const workspace = await createWorkspace();
    const outputPath = join(workspace, "page-spec.json");
    await writeFile(outputPath, "sentinel", "utf8");

    const result = await runPageSpecGeneration(
      optionsFor(workspace, async () => JSON.stringify(VALID_SPEC), {
        confirmOverwrite: async () => true,
      }),
    );

    expect(result.written).toBe(true);
    expect(JSON.parse(await readFile(outputPath, "utf8")).schemaVersion).toBe(2);
  });

  it("keeps the existing file when overwrite is declined", async () => {
    const workspace = await createWorkspace();
    const outputPath = join(workspace, "page-spec.json");
    await writeFile(outputPath, "sentinel", "utf8");
    const requestSpec = vi.fn(async () => JSON.stringify(VALID_SPEC));

    await expect(
      runPageSpecGeneration(
        optionsFor(workspace, requestSpec, { confirmOverwrite: async () => false }),
      ),
    ).rejects.toMatchObject({ code: "output_exists" });
    expect(requestSpec).not.toHaveBeenCalled();
    expect(await readFile(outputPath, "utf8")).toBe("sentinel");
  });

  it("never writes an invalid JSON response", async () => {
    const workspace = await createWorkspace();

    try {
      await runPageSpecGeneration(optionsFor(workspace, async () => "not a JSON document"));
      expect.unreachable();
    } catch (error) {
      expect(codeOf(error)).toBe("invalid_json");
    }

    expect(existsSync(join(workspace, "page-spec.json"))).toBe(false);
  });

  it("never writes an invalid PageSpec", async () => {
    const workspace = await createWorkspace();
    const invalid = {
      ...VALID_SPEC,
      acceptance: { routes: ["/", "/"], maxRepairAttempts: 3 },
    };

    try {
      await runPageSpecGeneration(optionsFor(workspace, async () => JSON.stringify(invalid)));
      expect.unreachable();
    } catch (error) {
      expect(codeOf(error)).toBe("invalid_spec");
      expect((error as PageSpecGeneratorError).details.join("\n")).toContain("duplicate_route");
    }

    expect(existsSync(join(workspace, "page-spec.json"))).toBe(false);
  });

  it("fails before the agent when rules.md omits mandatory facts", async () => {
    const workspace = await createWorkspace("# ACME\n");
    const requestSpec = vi.fn(async () => JSON.stringify(VALID_SPEC));

    try {
      await runPageSpecGeneration(optionsFor(workspace, requestSpec));
      expect.unreachable();
    } catch (error) {
      expect(codeOf(error)).toBe("missing_fields");
      expect((error as PageSpecGeneratorError).details).toEqual(
        expect.arrayContaining([
          "project.id — missing from ## Project",
          "seo.title — missing from ## SEO",
        ]),
      );
    }

    expect(requestSpec).not.toHaveBeenCalled();
    expect(existsSync(join(workspace, "page-spec.json"))).toBe(false);
  });

  it("reports missing rules facts without writing", async () => {
    const workspace = await createWorkspace();
    const missing = ["seo.title is required in rules.md under SEO"];

    try {
      await runPageSpecGeneration(optionsFor(workspace, async () => JSON.stringify({ missing })));
      expect.unreachable();
    } catch (error) {
      expect(codeOf(error)).toBe("missing_fields");
      expect((error as PageSpecGeneratorError).details).toEqual(missing);
    }

    expect(existsSync(join(workspace, "page-spec.json"))).toBe(false);
  });

  it("fails clearly when rules.md is missing", async () => {
    const workspace = await createWorkspace();
    const requestSpec = vi.fn(async () => JSON.stringify(VALID_SPEC));

    await expect(
      runPageSpecGeneration(
        optionsFor(workspace, requestSpec, { rulesPath: join(workspace, "absent.md") }),
      ),
    ).rejects.toMatchObject({ code: "rules_missing" });
    expect(requestSpec).not.toHaveBeenCalled();
  });

  it("fails clearly when rules.md is empty", async () => {
    const workspace = await createWorkspace("   \n");

    await expect(
      runPageSpecGeneration(optionsFor(workspace, async () => JSON.stringify(VALID_SPEC))),
    ).rejects.toMatchObject({ code: "rules_missing" });
  });

  it("fails clearly when the prototype package is missing", async () => {
    const workspace = await createWorkspace();
    const requestSpec = vi.fn(async () => JSON.stringify(VALID_SPEC));

    await expect(
      runPageSpecGeneration(
        optionsFor(workspace, requestSpec, { prototypeRoot: join(workspace, "prototype") }),
      ),
    ).rejects.toMatchObject({ code: "prototype_invalid" });
    expect(requestSpec).not.toHaveBeenCalled();
  });

  it("passes the root layout through the prototype validator", async () => {
    const workspace = await createWorkspace();

    try {
      await runPageSpecGeneration(
        optionsFor(workspace, async () => JSON.stringify(VALID_SPEC), {
          prototypeRoot: join(process.cwd(), "tests", "engine", "fixtures", "prototype-dirty"),
        }),
      );
      expect.unreachable();
    } catch (error) {
      expect(codeOf(error)).toBe("prototype_invalid");
      expect((error as PageSpecGeneratorError).details.length).toBeGreaterThan(0);
    }
  });
});
