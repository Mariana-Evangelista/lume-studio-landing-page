import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateSkillContent } from "@mastra/core/skills";

const FIXTURES = join(import.meta.dirname, "../fixtures/skills");

async function loadFixture(name: string): Promise<{ content: string; directoryName: string }> {
  const content = await readFile(join(FIXTURES, name, "SKILL.md"), "utf-8");
  return { content, directoryName: name };
}

describe("validateSkillContent (skills validation)", () => {
  it("accepts a valid skill", async () => {
    const fixture = await loadFixture("valid-sample");
    const result = validateSkillContent(fixture);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("rejects a skill whose name does not match the directory", async () => {
    const fixture = await loadFixture("invalid-name-mismatch");
    const result = validateSkillContent(fixture);

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.join(" ")).toMatch(/name/i);
  });

  it("rejects a skill without a description", async () => {
    const fixture = await loadFixture("invalid-missing-description");
    const result = validateSkillContent(fixture);

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(/description/i);
  });

  it("rejects a skill with an invalid name format", async () => {
    const fixture = await loadFixture("invalid-bad-name-format");
    const result = validateSkillContent(fixture);

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});