import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import { gotoPage } from "../../utils/navigation";

test("SEO head — social cards, indexability, and single-locale canonical", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const { project, seo } = pageSpec;

  await expect(page.locator("title")).toHaveCount(1);
  await expect(page.locator('meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    seo.robots,
  );
  await expect(page.locator('meta[name="keywords"]')).toHaveAttribute(
    "content",
    seo.keywords.join(", "),
  );

  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    seo.title,
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    seo.description,
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    seo.canonical,
  );
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "website",
  );

  const ogImage = page.locator('meta[property="og:image"]');
  await expect(ogImage).toHaveCount(1);
  const ogImageUrl = await ogImage.getAttribute("content");
  expect(ogImageUrl?.startsWith(project.baseUrl)).toBe(true);
  expect(ogImageUrl).not.toBe(seo.ogImage);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
    "content",
    "1200",
  );
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute(
    "content",
    "630",
  );

  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    "content",
    ogImageUrl ?? "",
  );

  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
});
