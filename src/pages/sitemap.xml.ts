import type { APIRoute } from "astro";
import { absoluteUrl, site } from "../config/site";
import { pages } from "../static-data/pages";

export const prerender = true;

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const indexable = !site.robots.split(",").some((directive) => directive.trim() === "noindex");

export const GET: APIRoute = () => {
  const urls = indexable
    ? pages
        .map(
          (page) => `  <url>
    <loc>${escapeXml(absoluteUrl(page.path))}</loc>
    <changefreq>monthly</changefreq>
    <priority>${page.path === "/" ? "1.0" : "0.8"}</priority>
  </url>`,
        )
        .join("\n")
    : "";

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
