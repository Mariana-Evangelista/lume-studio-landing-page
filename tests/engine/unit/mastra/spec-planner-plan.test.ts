import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import { EngineFailureError } from "../../../../src/engine/failures/failure";
import { DesignManifestSchema, type PageSpecV2 } from "../../../../src/engine/schemas";
import { buildTaskPlan } from "../../../../src/engine/planner/task-plan";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const CHANGE_ID = "add-acme-landing";

function spec(): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

describe("buildTaskPlan", () => {
  it("assigns manifest-mapped behaviors to their section and keeps global ones on the foundation", () => {
    const manifest = DesignManifestSchema.parse({
      generatedAt: "2026-12-01T00:00:00.000Z",
      prototypeHash: "sha256:test",
      viewports: [{ name: "desktop", width: 1440, height: 1024 }],
      sections: [
        {
          id: "hero",
          selector: '[data-section="hero"]',
          interactions: [
            {
              trigger: "click",
              target: "[data-drop-toggle]",
              action: "toggle",
              expectedResult: "The menu opens.",
            },
          ],
        },
      ],
    });
    const behaviors: PageSpecV2["behaviors"] = [
      {
        id: "external-link-lumestudio",
        trigger: "click",
        target: 'a[href="https://lumestudio.mevangelista.com"]',
        action: "open",
        expectedResult: "The link opens in a new tab.",
      },
      {
        id: "about-dropdown",
        trigger: "click",
        target: "[data-drop-toggle]",
        action: "toggle",
        expectedResult: "The menu opens.",
      },
    ];

    const tasks = buildTaskPlan({ ...spec(), behaviors }, CHANGE_ID, {
      manifests: { index: manifest },
    });

    expect(tasks.tasks.find((task) => task.id === "01-foundation")?.behaviors).toEqual([
      "external-link-lumestudio",
    ]);
    expect(tasks.tasks.find((task) => task.id === "02-hero")?.behaviors).toEqual([
      "about-dropdown",
    ]);
  });

  it("adds a Sanity foundation task that prepares the deployment adapter", () => {
    const normalized = normalizePageSpec({
      ...single,
      integrations: {
        sanity: {
          projectId: "project",
          dataset: "production",
          preview: { mode: "on-demand", route: "/preview" },
        },
      },
      deployment: { mode: "static", adapter: "vercel", prerender: [] },
    });
    if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));

    const tasks = buildTaskPlan(normalized.data, CHANGE_ID);
    const ids = tasks.tasks.map((task) => task.id);
    const foundation = tasks.tasks.find((task) => task.id.endsWith("-sanity-foundation"));
    const previewTask = tasks.tasks.find((task) => task.id.endsWith("-sanity-preview"));
    const admin = tasks.tasks.find((task) => task.id.endsWith("-sanity-admin-studio"));

    expect(foundation).toBeDefined();
    expect(ids.indexOf(foundation!.id)).toBeLessThan(ids.indexOf(previewTask!.id));
    expect(ids.indexOf(previewTask!.id)).toBeLessThan(ids.indexOf(admin!.id));
    expect(foundation?.files.owned).toEqual([
      "package.json",
      "package-lock.json",
      "astro.config.mjs",
    ]);
    expect(foundation?.acceptance.join(" ")).toContain("@astrojs/vercel");
    expect(previewTask?.dependsOn).toContain(foundation!.id);
    expect(admin?.dependsOn).toContain(foundation!.id);
  });

  it("keeps unmapped behaviors on the global task when no manifest is available", () => {
    const behaviors: PageSpecV2["behaviors"] = [
      {
        id: "external-link-lumestudio",
        trigger: "click",
        target: 'a[href="https://lumestudio.mevangelista.com"]',
        action: "open",
        expectedResult: "The link opens in a new tab.",
      },
      {
        id: "about-dropdown",
        trigger: "click",
        target: "[data-drop-toggle]",
        action: "toggle",
        expectedResult: "The menu opens.",
      },
    ];

    const tasks = buildTaskPlan({ ...spec(), behaviors }, CHANGE_ID);

    expect(tasks.tasks.find((task) => task.id === "01-foundation")?.behaviors).toEqual([
      "external-link-lumestudio",
      "about-dropdown",
    ]);
  });

  it("builds a deterministic landing plan from the PageSpec", () => {
    const tasks = buildTaskPlan(spec(), CHANGE_ID);

    expect(tasks.changeId).toBe(CHANGE_ID);
    expect(tasks.tasks.map((task) => task.id)).toEqual([
      "01-foundation",
      "02-hero",
      "03-features",
      "04-seo-assets-404",
      "05-e2e-and-gates",
      "06-architecture-refactor",
      "07-architecture-audit",
      "08-seo-audit",
      "09-qa-audit",
      "10-cro-audit",
      "11-remediation",
    ]);
    expect(tasks.tasks[1]).toMatchObject({
      agent: "astro-builder",
      pageId: "index",
      sectionId: "hero",
      dependsOn: ["01-foundation"],
    });
    expect(tasks.tasks[1]?.files.owned).toContain("src/components/sections/hero/**");
    expect(tasks.tasks[1]?.files.owned).toContain("src/assets/hero/**");
    expect(tasks.tasks[1]?.files.readOnly).toContain("src/components/ui/**");
    expect(tasks.tasks[1]?.files.readOnly).toContain("src/assets/shared/**");
    expect(tasks.tasks[1]?.files.readOnly).toContain("prototype/**");
    expect(tasks.tasks[0]?.files.owned).toContain("src/styles/global.css");
    expect(tasks.tasks[0]?.files.owned).toContain("src/components/ui/**");
    expect(tasks.tasks[0]?.files.owned).toContain("src/assets/**");
    expect(tasks.tasks[0]?.files.readOnly).not.toContain("src/styles/global.css");
    expect(tasks.tasks[0]?.files.readOnly).toContain("src/config/site.ts");
    expect(tasks.tasks[0]?.files.readOnly).toContain("src/static-data/pages.ts");
    expect(tasks.tasks[0]?.acceptance.join(" ")).toMatch(/materializers/);
    expect(tasks.tasks[0]?.acceptance.join(" ")).toMatch(/src\/assets/);
    expect(tasks.tasks[0]?.acceptance.join(" ")).toMatch(/public\/fonts/);
    expect(tasks.tasks[3]).toMatchObject({
      agent: "astro-builder",
      pageId: "index",
      dependsOn: ["01-foundation"],
    });
    expect(tasks.tasks[3]?.files.owned).toContain("tests/project/seo.spec.ts");
    expect(tasks.tasks[4]).toMatchObject({
      agent: "astro-builder",
      dependsOn: ["01-foundation", "02-hero", "03-features", "04-seo-assets-404"],
    });
    expect(tasks.tasks[4]?.files.owned).toEqual([
      "tests/utils/navigation.ts",
      "tests/utils/visual.ts",
      "tests/project/e2e/**",
    ]);
    expect(tasks.tasks[5]).toMatchObject({
      agent: "astro-builder",
      sectionId: "global",
      allowEmpty: true,
      dependsOn: ["05-e2e-and-gates"],
    });
    expect(tasks.tasks[5]?.files.owned).toEqual(["src/components/**", "src/assets/**"]);
    expect(tasks.tasks[6]).toMatchObject({
      agent: "architecture-reviewer",
      sectionId: "global",
      reportOnly: true,
      dependsOn: ["06-architecture-refactor"],
    });
    expect(tasks.tasks[6]?.files.owned).toEqual([".workflow/architecture-report.json"]);
    expect(tasks.tasks[7]).toMatchObject({
      agent: "seo-auditor",
      reportOnly: true,
      dependsOn: ["07-architecture-audit"],
    });
    expect(tasks.tasks[7]?.files.owned).toEqual([".workflow/seo-report.json"]);
    expect(tasks.tasks[8]).toMatchObject({
      agent: "qa-reviewer",
      reportOnly: true,
      dependsOn: ["05-e2e-and-gates"],
    });
    expect(tasks.tasks[8]?.files.owned).toEqual([".workflow/qa-report.json"]);
    expect(tasks.tasks[9]).toMatchObject({
      agent: "cro-auditor",
      reportOnly: true,
      dependsOn: ["09-qa-audit"],
    });
    expect(tasks.tasks[9]?.files.owned).toEqual([".workflow/cro-report.json"]);
    expect(tasks.tasks[10]).toMatchObject({
      agent: "remediation-engineer",
      sectionId: "global",
      allowEmpty: true,
      dependsOn: ["10-cro-audit"],
    });
    expect(tasks.tasks[10]?.files.owned).toContain("src/components/**");
    expect(tasks.tasks[10]?.files.owned).toContain("prototype/copy.json");
    expect(tasks.tasks[10]?.files.owned).toContain("page-spec.json");
    expect(tasks.tasks[10]?.files.owned).toContain("astro.config.mjs");
    expect(tasks.tasks[10]?.files.owned).toContain("astro.config.ts");
    expect(tasks.tasks[10]?.files.owned).not.toContain("src/sanity/**");
    expect(tasks.tasks[10]?.files.owned).not.toContain("sanity.config.ts");
    expect(tasks.tasks[10]?.files.owned).not.toContain("sanity.cli.ts");
    expect(tasks.tasks[10]?.files.readOnly).toContain(".workflow/architecture-report.json");
    expect(tasks.tasks[10]?.files.readOnly).toContain(".workflow/seo-report.json");
    expect(tasks.tasks[10]?.files.readOnly).toContain(".workflow/qa-report.json");
    expect(tasks.tasks[10]?.files.readOnly).toContain(".workflow/cro-report.json");
    expect(tasks.tasks.some((task) => task.id.includes("sanity-"))).toBe(false);
    for (const task of tasks.tasks) {
      expect(task.files.owned.length).toBeGreaterThan(0);
      expect(task.files.owned.join(" ")).not.toContain("src/engine/");
      if (!task.id.includes("sanity-")) {
        expect(task.files.owned.join(" ")).not.toContain("package.json");
      }
      for (const generated of ["src/config/site.ts", "src/static-data/pages.ts"]) {
        expect(task.files.owned).not.toContain(generated);
        expect(task.files.readOnly.join(" ")).toContain(generated);
      }
    }
  });

  it("uses only the canonical index page id", () => {
    const tasks = buildTaskPlan(spec(), CHANGE_ID);

    expect(tasks.tasks.every((task) => task.pageId !== "home")).toBe(true);
    expect(tasks.tasks.find((task) => task.id === "01-foundation")?.pageId).toBe("index");
  });

  it("creates exactly one task per PageSpec section and no stale section task", () => {
    const onlyHero = structuredClone(spec());
    onlyHero.content.sections = onlyHero.content.sections.filter(
      (section) => section.id !== "features",
    );

    const tasks = buildTaskPlan(onlyHero, CHANGE_ID);
    const sectionTasks = tasks.tasks.filter((task) => task.sectionId === "hero");

    expect(sectionTasks).toHaveLength(1);
    expect(tasks.tasks.some((task) => task.sectionId === "features")).toBe(false);
    expect(tasks.tasks.map((task) => task.title).join(" ")).not.toMatch(/features/i);
    expect(tasks.tasks.map((task) => task.description).join(" ")).not.toMatch(/0\.\.11/);
  });

  it("references only skills installed in the workspace", () => {
    const installed = new Set(readdirSync(join(process.cwd(), ".opencode", "skills")));
    const tasks = buildTaskPlan(spec(), CHANGE_ID);

    for (const task of tasks.tasks) {
      for (const skill of task.skills) {
        expect(installed.has(skill)).toBe(true);
      }
    }
  });

  it("adds the Sanity task only when the integration exists", () => {
    const withSanity = structuredClone(spec());
    withSanity.integrations.sanity = {
      projectId: "project",
      dataset: "production",
      apiVersion: "2026-01-01",
      readTokenEnv: "SANITY_READ_TOKEN",
      writeTokenEnv: "SANITY_WRITE_TOKEN",
      previewSecretEnv: "SANITY_PREVIEW_SECRET",
      publicContent: "code",
      releases: false,
      publish: {
        mode: "manual",
        relayRoute: "/api/sanity/publish",
        statusDocument: "deploymentStatus",
        dev: { mode: "test", runner: "local" },
      },
      media: { video: false },
      preview: { mode: "on-demand", route: "/preview" },
    };
    withSanity.libraries.allowed = [...withSanity.libraries.allowed, "@sanity/client"];

    const tasks = buildTaskPlan(withSanity, CHANGE_ID);
    const foundation = tasks.tasks.find((task) => task.id.includes("sanity-foundation"));
    const previewTask = tasks.tasks.find((task) => task.id.includes("sanity-preview"));
    const admin = tasks.tasks.find((task) => task.id.includes("sanity-admin-studio"));

    expect(foundation).toBeDefined();
    expect(foundation?.acceptance.join(" ")).toContain("PUBLIC_SANITY_DATASET");
    expect(foundation?.acceptance.join(" ")).toContain("process.loadEnvFile");
    expect(previewTask).toBeDefined();
    expect(admin).toBeDefined();
    expect(previewTask?.dependsOn).toContain("01-foundation");
    expect(previewTask?.dependsOn).toContain("04-seo-assets-404");
    expect(previewTask?.files.owned).toContain("src/pages/preview/**");
    expect(previewTask?.files.owned).toContain("src/sanity/*.ts");
    expect(previewTask?.files.owned).not.toContain("package.json");
    expect(previewTask?.files.owned).not.toContain("astro.config.mjs");
    expect(previewTask?.files.owned).toContain("tests/project/sanity-resolver.spec.ts");
    expect(previewTask?.files.owned).toContain("tests/project/sanity-preview.spec.ts");
    expect(previewTask?.files.owned).not.toContain("src/pages/admin/**");
    expect(previewTask?.acceptance.join(" ")).toContain("resolvePreviewSiteContent");
    expect(previewTask?.acceptance.join(" ")).toContain("static-data");
    expect(previewTask?.acceptance.join(" ")).toContain("astro dev");
    expect(admin?.dependsOn).toContain(previewTask?.id);
    expect(admin?.files.owned).toContain("src/pages/admin/**");
    expect(admin?.files.owned).toContain("sanity.config.ts");
    expect(admin?.files.owned).toContain("astro.config.mjs");
    expect(admin?.files.owned).not.toContain("package.json");
    expect(admin?.acceptance.join(" ")).toContain("/admin");
    expect(admin?.acceptance.join(" ")).toContain("Studio");
    expect(admin?.acceptance.join(" ")).toContain("PUBLIC_SANITY_DATASET");
    expect(admin?.acceptance.join(" ")).toContain("suppressed");
    expect(admin?.acceptance.join(" ")).toContain("initialValue");
    expect(previewTask?.files.owned).not.toContain("src/static-data/index.ts");
    expect(tasks.tasks.at(-1)?.agent).toBe("remediation-engineer");
    expect(tasks.tasks.at(-1)?.id).toMatch(/-remediation$/);
    expect(tasks.tasks.at(-1)?.files.owned).toContain("src/sanity/**");
    expect(tasks.tasks.at(-1)?.files.owned).toContain("sanity.config.ts");
    expect(tasks.tasks.at(-1)?.files.owned).toContain("sanity.cli.ts");
    expect(tasks.tasks.at(-1)?.files.owned).toContain("astro.config.mjs");
  });

  it("fails before worktree creation when a section has no usable copy", () => {
    const broken = structuredClone(spec());
    const hero = broken.content.sections.find((section) => section.id === "hero");
    if (hero) {
      delete hero.copyKey;
    }

    expect(() => buildTaskPlan(broken, CHANGE_ID)).toThrow(EngineFailureError);
    expect(() => buildTaskPlan(broken, CHANGE_ID)).toThrow(/no copyKey and no inline copy/);
  });
});
