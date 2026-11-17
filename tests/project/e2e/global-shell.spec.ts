import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import { gotoPage } from "../../utils/navigation";

test("global shell — brand tokens, metadata, and motion", async ({ page }) => {
  const response = await gotoPage(page, "/");

  await expect(page.locator("html")).toHaveAttribute(
    "lang",
    pageSpec.project.language,
  );
  await expect(page).toHaveTitle(pageSpec.seo.title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    pageSpec.seo.description,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    pageSpec.seo.canonical,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    pageSpec.seo.robots,
  );

  const headerSection = pageSpec.content.sections.find(
    ({ id }) => id === "header",
  );
  const brand = headerSection?.copy.brand;
  if (typeof brand !== "string") {
    throw new Error("Header brand copy is missing from the PageSpec");
  }
  await expect(page.locator("header img").first()).toHaveAttribute(
    "alt",
    brand,
  );

  const jsonLd = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(JSON.parse(jsonLd ?? "null")).toEqual(pageSpec.seo.structuredData[0]);

  const shell = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const body = getComputedStyle(document.body);

    return {
      background: body.backgroundColor,
      color: body.color,
      fontFamily: body.fontFamily,
      headerHeight: root.getPropertyValue("--header-h").trim(),
      primary: root.getPropertyValue("--color-primary").trim(),
      surface: root.getPropertyValue("--color-surface").trim(),
      serif: root.getPropertyValue("--font-serif").trim(),
      radiusLg: root.getPropertyValue("--radius-lg").trim(),
      spacing4: root.getPropertyValue("--spacing-4").trim(),
      scrollBehavior: root.scrollBehavior,
    };
  });

  const expectedHeaderHeight =
    (page.viewportSize()?.width ?? 0) >= 1024 ? "5.5rem" : "4.25rem";

  expect(shell.background).toBe("rgb(250, 248, 244)");
  expect(shell.color).toBe("rgb(41, 38, 35)");
  expect(shell.fontFamily).toContain("Montserrat");
  expect(shell.headerHeight).toBe(expectedHeaderHeight);
  expect(shell.primary.toLowerCase()).toBe("#8c5b3e");
  expect(shell.surface.toLowerCase()).toBe("#faf8f4");
  expect(shell.serif).toContain("Cormorant Garamond");
  expect(shell.radiusLg).toBe("12px");
  expect(shell.spacing4).toBe("1rem");
  expect(shell.scrollBehavior).toBe("smooth");

  const metaCsp = await page
    .locator('meta[http-equiv="content-security-policy"]')
    .getAttribute("content");
  const headerCsp = response?.headers()["content-security-policy"];
  const csp = metaCsp ?? headerCsp ?? "";

  expect(csp).toContain("script-src");
  expect(csp).toContain("style-src");
  expect(csp).not.toContain("'unsafe-inline'");

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedScrollBehavior = await page.evaluate(
    () => getComputedStyle(document.documentElement).scrollBehavior,
  );
  expect(reducedScrollBehavior).toBe("auto");
});
