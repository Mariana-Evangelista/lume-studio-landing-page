import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkIntegrations } from "../../../scripts/checks/check-integrations";

async function temporaryRoot(): Promise<string> {
  return mkdtemp(join(tmpdir(), "integrations-"));
}

describe("checkIntegrations without Sanity", () => {
  it("accepts a project with no Sanity artifacts", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects an installed Sanity client when the integration is absent", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: { dependencies: { "@sanity/client": "1.0.0" } },
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_client_unexpected");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a Sanity source tree when the integration is absent", async () => {
    const root = await temporaryRoot();
    try {
      await mkdir(join(root, "src", "sanity"), { recursive: true });
      await writeFile(join(root, "src", "sanity", "client.ts"), "export {};\n");

      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_config_unexpected");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects an enabled integration without the Sanity client", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {
          integrations: {
            sanity: { preview: { mode: "on-demand" } },
          },
        },
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_client_missing");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function sanityProject(config: string): Promise<string> {
  const root = await temporaryRoot();
  await writeFile(join(root, "sanity.config.ts"), "export default {};\n");
  await mkdir(join(root, "src", "pages", "admin"), { recursive: true });
  await writeFile(
    join(root, "src", "pages", "admin", "index.astro"),
    '---\nimport { StudioComponent } from "@sanity/astro/studio/studio-component";\n---\n<meta name="robots" content="noindex, nofollow" />\n<StudioComponent client:load />\n',
  );
  await mkdir(join(root, "public"), { recursive: true });
  await writeFile(
    join(root, "public", "_headers"),
    "/admin\n  Cache-Control: no-store\n  X-Robots-Tag: noindex\n",
  );
  await writeFile(join(root, "astro.config.mjs"), config);
  return root;
}

const SANITY_SPEC = {
  integrations: { sanity: { preview: { mode: "off" } } },
} as const;

const SANITY_PACKAGES = { dependencies: { "@sanity/client": "8.0.0", "@sanity/astro": "4.0.0" } };

function errorCodes(result: Awaited<ReturnType<typeof checkIntegrations>>): string[] {
  return result.success ? [] : result.errors.map((error) => error.code);
}

describe("checkIntegrations admin route ownership", () => {
  it("rejects a project page that competes with the injected Studio route", async () => {
    const root = await sanityProject(
      'import sanity from "@sanity/astro";\nexport default { integrations: [sanity({ studioBasePath: "/admin" })] };\n',
    );
    try {
      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("admin_route_duplicate");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a project that suppresses the injected Studio route", async () => {
    const root = await sanityProject(
      'import sanity from "@sanity/astro";\nexport default { integrations: [withoutStudioRoute(sanity({ studioBasePath: "/admin" }))] };\n',
    );
    try {
      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("admin_route_duplicate");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("checkIntegrations public copy", () => {
  const PUBLISHED_SPEC = {
    integrations: { sanity: { publicContent: "published", preview: { mode: "off" } } },
  } as const;

  it("rejects a published project whose public pages do not read the document", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await writeFile(join(root, "src", "pages", "index.astro"), "---\n---\n");

      const result = await checkIntegrations({
        root,
        spec: PUBLISHED_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("public_content_unread");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a published project whose public page reads the resolver", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await writeFile(
        join(root, "src", "pages", "index.astro"),
        '---\nimport { resolveSiteContent } from "../sanity/resolver";\nconst content = await resolveSiteContent();\n---\n',
      );

      const result = await checkIntegrations({
        root,
        spec: PUBLISHED_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("public_content_unread");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  it("rejects a public page that reads Sanity", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await writeFile(
        join(root, "src", "pages", "index.astro"),
        '---\nimport { resolvePreviewSiteContent } from "../sanity/resolver";\n---\n',
      );

      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("public_page_reads_sanity");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a preview route that reads Sanity", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await mkdir(join(root, "src", "pages", "preview"), { recursive: true });
      await writeFile(
        join(root, "src", "pages", "preview", "[...path].astro"),
        '---\nimport { resolvePreviewSiteContent } from "../../sanity/resolver";\n---\n',
      );

      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("public_page_reads_sanity");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
