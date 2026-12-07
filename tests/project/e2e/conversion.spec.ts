import { expect, test } from "@playwright/test";
import { indexPageCopy } from "../../../src/static-data";
import { openIndexPage, sectionLocator } from "./support";

const PLAIN_SECTIONS = [
  "about-introduction",
  "about-classes",
  "about-first-visit",
  "about-instructors",
  "about-testimonials",
  "faq",
] as const;

test("only sections with prototype evidence offer a CTA", async ({ page }) => {
  await openIndexPage(page);

  await expect(sectionLocator(page, "header").locator("[data-cta]")).not.toHaveCount(0);

  for (const sectionId of ["hero", "pricing", "visit-details", "footer"] as const) {
    await expect(sectionLocator(page, sectionId).locator("[data-cta]").first()).toBeVisible();
  }

  for (const sectionId of PLAIN_SECTIONS) {
    await expect(sectionLocator(page, sectionId).locator("[data-cta]")).toHaveCount(0);
  }
});

test("CTA labels and destinations follow the static copy", async ({ page }) => {
  await openIndexPage(page);

  const expectations = [
    { sectionId: "header", cta: indexPageCopy.header.cta },
    { sectionId: "hero", cta: indexPageCopy.hero.cta },
    { sectionId: "visit-details", cta: indexPageCopy.visitDetails.cta },
    { sectionId: "footer", cta: indexPageCopy.footer.cta },
  ] as const;

  for (const { sectionId, cta } of expectations) {
    const links = sectionLocator(page, sectionId).locator(`[data-cta][href="${cta.href}"]`);
    await expect(links.first()).toContainText(cta.label);
  }

  await expect(sectionLocator(page, "pricing")).toContainText(indexPageCopy.pricing.cta.label);
});

test("CTA clicks emit one attribution event with the source section", async ({ page }) => {
  await openIndexPage(page);

  await page.evaluate(() => {
    const captured: string[] = [];
    Object.assign(globalThis, { __ctaEvents: captured });

    document.addEventListener("lume:cta-click", (event) => {
      captured.push((event as CustomEvent<{ section: string }>).detail.section);
    });
  });

  await sectionLocator(page, "hero").locator("[data-cta]").first().click();

  const events = await page.evaluate(
    () => (globalThis as { __ctaEvents?: string[] }).__ctaEvents ?? [],
  );

  expect(events).toEqual(["hero"]);
});
