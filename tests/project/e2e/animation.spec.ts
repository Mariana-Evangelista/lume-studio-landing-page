import { expect, test } from "@playwright/test";
import {
  expectIndexSectionsRendered,
  indexPageDefinition,
  openIndexPage,
  sectionLocator,
} from "./support";
import {
  expectDriftTargetsDrifted,
  expectRevealTargetsRevealed,
  readAnimationDelayMs,
  readAnimationDurationMs,
  readOpacity,
  scrollSectionIntoView,
  waitForMotionEnabled,
} from "../../utils/visual";

const revealSections = [
  "about-introduction",
  "about-classes",
  "about-first-visit",
  "about-instructors",
  "about-testimonials",
  "pricing",
  "faq",
  "visit-details",
] as const;

const driftSections = [
  "about-introduction",
  "about-classes",
  "about-instructors",
  "visit-details",
] as const;

test("every declared section reveals its content on scroll", async ({ page }) => {
  await openIndexPage(page);
  await waitForMotionEnabled(page);

  for (const sectionId of revealSections) {
    const section = await scrollSectionIntoView(page, sectionId);
    await expectRevealTargetsRevealed(section);
  }
});

test("every declared image drifts into place on scroll", async ({ page }) => {
  await openIndexPage(page);
  await waitForMotionEnabled(page);

  for (const sectionId of driftSections) {
    const section = await scrollSectionIntoView(page, sectionId);
    await expectDriftTargetsDrifted(section);
  }
});

test("hero copy keeps the staged entrance keyframes", async ({ page }) => {
  await openIndexPage(page);

  const eyebrow = page.locator("#hero p").first();
  const headline = page.locator("#hero-title span").first();
  const action = page.locator('#hero a[href^="https://"]').first();

  await expect(eyebrow).toHaveCSS("animation-name", "hero-in");
  await expect(headline).toHaveCSS("animation-name", "hero-in");
  await expect(action).toHaveCSS("animation-name", "hero-in");
});

test("hero promise and CTA paint within 250ms", async ({ page }) => {
  await openIndexPage(page);

  const headline = page.locator("#hero-title span").first();
  const action = page.locator('#hero a[href^="https://"]').first();

  for (const target of [headline, action]) {
    const total = (await readAnimationDurationMs(target)) + (await readAnimationDelayMs(target));

    expect(total).toBeLessThanOrEqual(250);
  }
});

test("reduced motion removes long durations and keeps every section visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openIndexPage(page);

  const eyebrow = page.locator("#hero p").first();

  expect(await readAnimationDurationMs(eyebrow)).toBeLessThanOrEqual(1);

  for (const sectionId of revealSections) {
    const reveals = sectionLocator(page, sectionId).locator("[data-reveal]");
    const count = await reveals.count();

    for (let index = 0; index < count; index += 1) {
      expect(await readOpacity(reveals.nth(index))).toBe(1);
    }
  }

  for (const sectionId of driftSections) {
    const drifts = sectionLocator(page, sectionId).locator("[data-drift]");
    const count = await drifts.count();

    for (let index = 0; index < count; index += 1) {
      expect(await readOpacity(drifts.nth(index))).toBe(1);
    }
  }
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("renders every section with visible copy", async ({ page }) => {
    const response = await page.goto(indexPageDefinition.path, { waitUntil: "domcontentloaded" });

    expect(response?.status()).toBe(200);
    await expectIndexSectionsRendered(page);
    await expect(page.locator("#hero-title")).toBeVisible();
    await expect(page.locator("#hero p").first()).toHaveCSS("opacity", "1");

    for (const sectionId of revealSections) {
      const reveals = sectionLocator(page, sectionId).locator("[data-reveal]");
      const count = await reveals.count();

      for (let index = 0; index < count; index += 1) {
        await expect(reveals.nth(index)).toHaveCSS("opacity", "1");
      }
    }
  });
});
