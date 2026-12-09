import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { absoluteUrl, site } from "../../src/config/site";
import { notFoundCopy } from "../../src/static-data";
import { pages } from "../../src/static-data/pages";

type ManifestIcon = {
  readonly src: string;
  readonly type: string;
  readonly sizes?: string;
};

type SiteManifest = {
  readonly id?: string;
  readonly name: string;
  readonly short_name: string;
  readonly description: string;
  readonly lang?: string;
  readonly start_url: string;
  readonly scope?: string;
  readonly display: string;
  readonly theme_color: string;
  readonly icons: readonly ManifestIcon[];
};

const homePage = pages[0];
const notFoundRobots = "noindex,nofollow";

const expectedIcons = [
  { src: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
  { src: "/icon-192.png", type: "image/png", sizes: "192x192" },
  { src: "/icon-512.png", type: "image/png", sizes: "512x512" },
  { src: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
] as const;

test.describe("seo surface", () => {
  test("home metadata matches the page spec", async ({ page }) => {
    await page.goto(homePage.path, { waitUntil: "domcontentloaded" });

    await expect(page).toHaveTitle(site.title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      site.description,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", site.robots);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", site.url);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      absoluteUrl(site.ogImage.path),
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      site.twitterCard,
    );
    await expect(page.locator("html")).toHaveAttribute("lang", site.language);
    await expect(page.locator("h1")).toHaveCount(1);

    const jsonLdBlocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const structuredTypes = jsonLdBlocks.flatMap((block) => {
      const entry = JSON.parse(block) as Record<string, unknown>;
      const type = entry["@type"];
      return typeof type === "string" ? [type] : [];
    });

    expect(structuredTypes).toEqual(expect.arrayContaining(["WebSite", "Person", "ProfilePage"]));
  });

  test("not found page stays localized and unindexed", async ({ page }) => {
    await page.goto("/404.html", { waitUntil: "domcontentloaded" });

    await expect(page).toHaveTitle(`${notFoundCopy.title} — ${site.name}`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      notFoundCopy.description,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", notFoundRobots);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", site.language);
    await expect(page.locator("h1")).toHaveText(notFoundCopy.title);
    await expect(page.getByText(notFoundCopy.description, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: notFoundCopy.backHome, exact: true }),
    ).toHaveAttribute("href", "/");

    const jsonLdBlocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const structuredTypes = jsonLdBlocks.flatMap((block) => {
      const entry = JSON.parse(block) as Record<string, unknown>;
      const type = entry["@type"];
      return typeof type === "string" ? [type] : [];
    });

    expect(structuredTypes).not.toContain("WebPage");
  });

  test("sitemap stays empty and robots blocks crawling", async ({ request }) => {
    const sitemapResponse = await request.get("/sitemap.xml");
    expect(sitemapResponse.status()).toBe(200);

    const sitemap = await sitemapResponse.text();
    const noindex = site.robots.split(",").some((directive) => directive.trim() === "noindex");
    const indexablePaths = new Set(noindex ? [] : pages.map((routePage) => routePage.path));

    for (const routePage of pages) {
      if (indexablePaths.has(routePage.path)) {
        expect(sitemap).toContain(`<loc>${absoluteUrl(routePage.path)}</loc>`);
      } else {
        expect(sitemap).not.toContain(`<loc>${absoluteUrl(routePage.path)}</loc>`);
      }
    }
    expect(sitemap).not.toContain("<lastmod>");
    expect(sitemap).not.toContain(`${site.url}/admin`);
    expect(sitemap).not.toContain(`${site.url}/preview`);

    const robotsResponse = await request.get("/robots.txt");
    expect(robotsResponse.status()).toBe(200);

    const robots = await robotsResponse.text();
    expect(robots).toMatch(/^User-agent:\s*\*/m);
    expect(robots).toMatch(/^Disallow:\s*\/$/m);
    expect(robots).not.toMatch(/^Allow:/m);
    expect(robots).not.toContain("Sitemap:");
  });

  test("public pages send a site-wide noindex header", async () => {
    const headers = await readFile(join(process.cwd(), "public/_headers"), "utf8");
    const hostConfig = JSON.parse(await readFile(join(process.cwd(), "vercel.json"), "utf8")) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    const globalRule = hostConfig.headers.find((rule) => rule.source === "/(.*)");

    expect(headers).toContain("X-Robots-Tag: noindex, nofollow");
    expect(globalRule?.headers).toContainEqual({
      key: "X-Robots-Tag",
      value: "noindex, nofollow",
    });
  });

  test("manifest and app icons are published", async ({ request }) => {
    const manifestResponse = await request.get("/site.webmanifest");
    expect(manifestResponse.status()).toBe(200);

    const manifest = (await manifestResponse.json()) as SiteManifest;
    expect(manifest.id).toBe("/");
    expect(manifest.name).toBe(site.name);
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(site.name.startsWith(manifest.short_name)).toBe(true);
    expect(manifest.description).toBe(site.description);
    expect(manifest.lang).toBe(site.language);
    expect(manifest.theme_color).toBe(site.themeColor);
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");

    for (const expected of expectedIcons) {
      const icon = manifest.icons.find((candidate) => candidate.src === expected.src);
      expect(icon).toBeDefined();
      expect(icon?.type).toBe(expected.type);
      expect(icon?.sizes).toBe(expected.sizes);
    }

    for (const icon of manifest.icons) {
      const iconResponse = await request.get(icon.src);
      expect(iconResponse.status()).toBe(200);
      if (icon.type === "image/png") {
        expect(iconResponse.headers()["content-type"]).toContain("image/png");
      }
    }

    const faviconResponse = await request.get("/favicon.ico");
    expect(faviconResponse.status()).toBe(200);

    const socialImageResponse = await request.get(site.ogImage.path);
    expect(socialImageResponse.status()).toBe(200);
    expect(socialImageResponse.headers()["content-type"]).toContain("image/png");
  });
});
