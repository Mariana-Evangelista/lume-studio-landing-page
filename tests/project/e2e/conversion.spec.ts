import { expect, test } from "@playwright/test";
import { indexPageCopy } from "../../../src/static-data";
import { openIndexPage, sectionLocator } from "./support";

test("every conversion section offers the free-trial action", async ({ page }) => {
  await openIndexPage(page);

  const tallyHref = indexPageCopy.hero.cta.href;
  const sections = [
    "hero",
    "about-first-visit",
    "about-testimonials",
    "pricing",
    "faq",
    "visit-details",
  ];

  for (const sectionId of sections) {
    const link = sectionLocator(page, sectionId).locator(`a[href="${tallyHref}"]`).first();
    await expect(link).toBeVisible();
  }
});

test("every trial CTA uses the same free-class label", async ({ page }) => {
  await openIndexPage(page);

  const tallyHref = indexPageCopy.hero.cta.href;
  const expected = indexPageCopy.hero.cta.label;
  const ctas = page.locator(`a[href="${tallyHref}"]`);
  const count = await ctas.count();

  expect(count).toBeGreaterThan(0);

  for (let index = 0; index < count; index += 1) {
    await expect(ctas.nth(index)).toContainText(expected);
  }
});

test("tally clicks emit one attribution event with the source section", async ({ page }) => {
  await page.route("**://tally.so/**", (route) => route.abort());
  await openIndexPage(page);

  await page.evaluate(() => {
    const captured: string[] = [];
    Object.assign(globalThis, { __ctaEvents: captured });

    document.addEventListener("lume:cta-click", (event) => {
      captured.push((event as CustomEvent<{ section: string }>).detail.section);
    });
  });

  const link = page.locator('[data-section="pricing"] a[href^="https://tally.so"]').first();
  await link.scrollIntoViewIfNeeded();
  await link.click();

  const events = await page.evaluate(
    () => (globalThis as { __ctaEvents?: string[] }).__ctaEvents ?? [],
  );

  expect(events).toEqual(["pricing"]);
});
