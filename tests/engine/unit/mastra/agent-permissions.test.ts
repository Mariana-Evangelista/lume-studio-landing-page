import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type Permission = {
  action: string;
  resource: string;
  effect: string;
};

function permissions(agent: string): Permission[] {
  const source = readFileSync(join(process.cwd(), ".opencode", "agents", `${agent}.md`), "utf8");
  const entries: Permission[] = [];
  let current: Partial<Permission> | undefined;
  let started = false;

  for (const line of source.split(/\r?\n/)) {
    if (line.trim() === "---") {
      if (started) break;
      started = true;
      continue;
    }
    if (!started) continue;
    const match = /^\s*(?:-\s*)?(action|resource|effect):\s*(.+?)\s*$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    const value = raw!.replace(/^["']|["']$/g, "");

    if (key === "action") {
      if (current) entries.push(current as Permission);
      current = { action: value };
      continue;
    }
    if (!current) continue;
    if (key === "resource") current.resource = value;
    if (key === "effect") current.effect = value;
  }
  if (current) entries.push(current as Permission);

  return entries.filter((entry) => entry.action && entry.resource && entry.effect);
}

function allows(agent: string, action: string, resource: string): boolean {
  return permissions(agent).some(
    (permission) =>
      permission.action === action &&
      permission.resource === resource &&
      permission.effect === "allow",
  );
}

function denies(agent: string, action: string, resource: string): boolean {
  return permissions(agent).some(
    (permission) =>
      permission.action === action &&
      permission.resource === resource &&
      permission.effect === "deny",
  );
}

describe("agent role separation", () => {
  it("lets the astro builder edit UI, SEO assets, public files and test utilities", () => {
    expect(allows("astro-builder", "edit", "src/**")).toBe(true);
    expect(allows("astro-builder", "edit", "public/**")).toBe(true);
    expect(allows("astro-builder", "edit", "tests/project/**")).toBe(true);
    expect(allows("astro-builder", "edit", "tests/utils/**")).toBe(true);
    expect(allows("astro-builder", "edit", "src/pages/404.astro")).toBe(false);
    expect(allows("astro-builder", "edit", "public/fonts/**")).toBe(false);
    expect(denies("astro-builder", "edit", "public/fonts/**")).toBe(true);
    expect(denies("astro-builder", "edit", "src/styles/global.css")).toBe(false);
    expect(allows("astro-builder", "edit", "src/styles/global.css")).toBe(true);
    expect(denies("astro-builder", "edit", "src/config/site.ts")).toBe(true);
    expect(denies("astro-builder", "edit", "src/static-data/pages.ts")).toBe(true);
    expect(denies("astro-builder", "read", "prototype/**")).toBe(false);
    expect(denies("astro-builder", "edit", "prototype/**")).toBe(true);
  });

  it("keeps auditors read-only except for their report", () => {
    const auditors = [
      ["architecture-reviewer", ".workflow/architecture-report.json"],
      ["seo-auditor", ".workflow/seo-report.json"],
      ["qa-reviewer", ".workflow/qa-report.json"],
      ["cro-auditor", ".workflow/cro-report.json"],
    ] as const;

    for (const [agent, report] of auditors) {
      const editAllows = permissions(agent).filter(
        (permission) => permission.action === "edit" && permission.effect === "allow",
      );

      expect(editAllows).toEqual([{ action: "edit", resource: report, effect: "allow" }]);
      expect(allows(agent, "edit", ".workflow/handoff.json")).toBe(false);
      expect(denies(agent, "edit", "src/**")).toBe(true);
      expect(denies(agent, "edit", "tests/**")).toBe(true);
      expect(denies(agent, "edit", "public/**")).toBe(true);
    }
  });

  it("keeps sanity-integrator as an implementation role", () => {
    expect(allows("sanity-integrator", "edit", "src/sanity/**")).toBe(true);
    expect(allows("sanity-integrator", "edit", "src/pages/preview/**")).toBe(true);
    expect(denies("sanity-integrator", "edit", "src/components/**")).toBe(true);
    expect(denies("sanity-integrator", "edit", "src/static-data/**")).toBe(true);
  });

  it("lets the remediation engineer fix product, copy and PageSpec findings", () => {
    expect(allows("remediation-engineer", "edit", "src/**")).toBe(true);
    expect(allows("remediation-engineer", "edit", "tests/project/**")).toBe(true);
    expect(allows("remediation-engineer", "edit", "public/**")).toBe(true);
    expect(allows("remediation-engineer", "edit", "prototype/copy.json")).toBe(true);
    expect(allows("remediation-engineer", "edit", "page-spec.json")).toBe(true);
    expect(allows("remediation-engineer", "edit", "astro.config.mjs")).toBe(true);
    expect(allows("remediation-engineer", "edit", "astro.config.ts")).toBe(true);
    expect(allows("remediation-engineer", "edit", "sanity.config.ts")).toBe(true);
    expect(allows("remediation-engineer", "edit", "sanity.cli.ts")).toBe(true);
    expect(denies("remediation-engineer", "edit", "prototype/index.html")).toBe(true);
    expect(denies("remediation-engineer", "edit", "src/engine/**")).toBe(true);
    expect(denies("remediation-engineer", "edit", "src/static-data/site-content.ts")).toBe(true);
    expect(denies("remediation-engineer", "edit", "src/config/**")).toBe(true);
    expect(denies("remediation-engineer", "edit", "package.json")).toBe(true);
    expect(denies("remediation-engineer", "edit", "playwright.config.*")).toBe(true);
    expect(denies("remediation-engineer", "edit", "tsconfig*.json")).toBe(true);
    expect(denies("remediation-engineer", "edit", "eslint.config.*")).toBe(true);
    expect(allows("remediation-engineer", "shell", "npm run *")).toBe(true);
    expect(denies("remediation-engineer", "shell", "git *")).toBe(true);
  });
});
