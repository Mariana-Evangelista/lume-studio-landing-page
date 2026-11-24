import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findMissingScriptTargets, isVersionAtLeast, parseVersion } from "../../../scripts/doctor";

describe("doctor version checks", () => {
  it("parses a version with a leading v", () => {
    expect(parseVersion("v24.22.1")).toEqual([24, 22, 1]);
  });

  it("compares versions by each numeric segment", () => {
    expect(isVersionAtLeast("24.22.1", "22.23.4")).toBe(true);
    expect(isVersionAtLeast("22.23.4", "22.23.4")).toBe(true);
    expect(isVersionAtLeast("22.23.3", "22.23.4")).toBe(false);
    expect(isVersionAtLeast("22.24.0", "22.23.4")).toBe(true);
  });
});

describe("doctor script targets", () => {
  let cwd: string;

  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), "doctor-"));
    await mkdir(join(cwd, "scripts", "smokes"), { recursive: true });
    await writeFile(join(cwd, "scripts", "smokes", "check-imports.ts"), "");
  });

  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true });
  });

  it("reports a script that points to a missing local file", () => {
    const missing = findMissingScriptTargets(
      {
        scripts: {
          "check:imports": "npx tsx scripts/smokes/check-imports.ts",
          "smoke:acp": "npx tsx scripts/smoke-acp.ts",
        },
      },
      cwd,
    );

    expect(missing).toEqual([
      { script: "smoke:acp", target: "scripts/smoke-acp.ts" },
    ]);
  });

  it("accepts scripts whose local targets exist", () => {
    const missing = findMissingScriptTargets(
      {
        scripts: {
          "check:imports": "npx tsx scripts/smokes/check-imports.ts",
          build: "astro build",
        },
      },
      cwd,
    );

    expect(missing).toEqual([]);
  });
});
