import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const BRAND_ASSET_FILES = [
  "favicon.ico",
  "favicon.svg",
  "og.png",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
] as const;

export function materializeFixtureSpec(): Record<string, unknown> {
  return {
    schemaVersion: 2,
    project: {
      id: "fixture-site",
      name: "Fixture Site",
      siteType: "landing",
      baseUrl: "https://fixture.example.com",
      defaultLocale: "en",
      locales: ["en"],
    },
    designReference: {
      type: "prototype",
      root: "prototype",
      entry: "index.html",
      report: "design-report.json",
      copy: "copy.json",
      screenshots: "screenshots",
      fonts: [],
    },
    content: {
      sections: [{ id: "hero", type: "hero", order: 0 }],
      pages: [],
    },
    libraries: { allowed: ["astro"], forbidden: [] },
    seo: {
      title: "Fixture Site",
      description: "Fixture description used by the materialize tests.",
    },
    integrations: {},
    deployment: { mode: "static", prerender: [] },
    acceptance: { routes: ["/"] },
  };
}

export async function writeBrandAssets(root: string): Promise<void> {
  await mkdir(join(root, "public"), { recursive: true });
  await Promise.all(
    BRAND_ASSET_FILES.map((file) => writeFile(join(root, "public", file), "", "utf8")),
  );
}

export async function writeMaterializedOutputs(root: string): Promise<void> {
  await mkdir(join(root, "src", "static-data"), { recursive: true });
  await mkdir(join(root, "src", "config"), { recursive: true });

  await writeFile(
    join(root, "src", "static-data", "site-content.ts"),
    'export const siteContent = { "hero": { "headline": "Fixture" } } as const;\n',
    "utf8",
  );
  await writeFile(
    join(root, "src", "static-data", "pages.ts"),
    'export const pages = [{ "id": "index", "path": "/", "sections": ["hero"] }] as const;\n',
    "utf8",
  );
  await writeFile(
    join(root, "src", "config", "site.ts"),
    'export const site = { name: "Fixture Site", url: "https://fixture.example.com" } as const;\n',
    "utf8",
  );
}
