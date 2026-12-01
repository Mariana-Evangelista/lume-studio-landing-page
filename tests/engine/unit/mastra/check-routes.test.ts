import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PageSpecV2Schema } from "../../../../src/engine/schemas";
import { checkPageRoutes, routeForPageFile } from "../../../../scripts/checks/check-routes";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createProject(files: string[]): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "check-routes-"));
  roots.push(root);

  for (const file of files) {
    await mkdir(join(root, "src", "pages", file, ".."), { recursive: true });
    await writeFile(join(root, "src", "pages", file), "", "utf8");
  }

  return root;
}

function specWithRoutes(routes: string[], sanity = false) {
  return PageSpecV2Schema.parse({
    ...single,
    acceptance: { ...single.acceptance, routes },
    integrations: sanity
      ? {
          sanity: {
            projectId: "project",
            dataset: "production",
            preview: { mode: "on-demand", route: "/preview" },
          },
        }
      : {},
    deployment: sanity
      ? { ...single.deployment, mode: "static", adapter: "vercel", prerender: [] }
      : single.deployment,
  });
}

describe("routeForPageFile", () => {
  it("maps page files to their routes", () => {
    expect(routeForPageFile("src/pages/index.astro")).toBe("/");
    expect(routeForPageFile("src/pages/about.astro")).toBe("/about");
    expect(routeForPageFile("src/pages/about/index.astro")).toBe("/about");
    expect(routeForPageFile("src/pages/404.astro")).toBeUndefined();
    expect(routeForPageFile("src/pages/blog/[slug].astro")).toBeUndefined();
    expect(routeForPageFile("src/pages/robots.txt.ts")).toBeUndefined();
  });
});

describe("checkPageRoutes", () => {
  it("accepts the routes declared by the PageSpec", async () => {
    const root = await createProject(["index.astro", "404.astro"]);

    const result = await checkPageRoutes({ root, pageSpec: specWithRoutes(["/"]) });

    expect(result.violations).toEqual([]);
    expect(result.checked).toEqual(["/"]);
  });

  it("reports a page route outside acceptance.routes", async () => {
    const root = await createProject(["index.astro", "script-probe.astro"]);

    const result = await checkPageRoutes({ root, pageSpec: specWithRoutes(["/"]) });

    expect(result.success).toBe(false);
    expect(result.violations.map((violation) => violation.route)).toEqual(["/script-probe"]);
  });

  it("allows the Sanity routes only when the integration is enabled", async () => {
    const root = await createProject(["index.astro", "admin.astro"]);
    const routes = ["/"];

    const disabled = await checkPageRoutes({ root, pageSpec: specWithRoutes(routes) });
    expect(disabled.violations.map((violation) => violation.route)).toEqual(["/admin"]);

    const enabled = await checkPageRoutes({
      root,
      pageSpec: specWithRoutes(routes, true),
    });
    expect(enabled.violations).toEqual([]);
  });
});
