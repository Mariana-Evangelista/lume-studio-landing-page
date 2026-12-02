import { expect, test } from "@playwright/test";
import {
  expectIndexSectionsRendered,
  indexPageDefinition,
  openIndexPage,
  sectionLocator,
} from "./support";
import {
  expectFirstDriftTargetDrifted,
  expectRevealTargetsRevealed,
  readAnimationDurationMs,
  readMotionState,
  readOpacity,
  scrollSectionIntoView,
  waitForMotionEnabled,
} from "../../utils/visual";

test("scroll reveals and image drift run once the page becomes interactive", async ({ page }) => {
  await openIndexPage(page);
  await waitForMotionEnabled(page);

  const introduction = await scrollSectionIntoView(page, "about-introduction");
  await expectRevealTargetsRevealed(introduction);

  const classes = await scrollSectionIntoView(page, "about-classes");
  await expectFirstDriftTargetDrifted(classes);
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

test("reduced motion removes long durations and keeps copy visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openIndexPage(page);

  const motionState = await readMotionState(page);
  const eyebrow = page.locator("#hero p").first();
  const introductionReveal = sectionLocator(page, "about-introduction")
    .locator("[data-reveal]")
    .first();

  expect(motionState.prefersReducedMotion).toBe(true);
  expect(await readAnimationDurationMs(eyebrow)).toBeLessThanOrEqual(1);
  expect(await readOpacity(introductionReveal)).toBe(1);
  await expect(eyebrow).toHaveCSS("opacity", "1");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("renders every section with visible copy", async ({ page }) => {
    const response = await page.goto(indexPageDefinition.path, { waitUntil: "domcontentloaded" });

    expect(response?.status()).toBe(200);
    await expectIndexSectionsRendered(page);
    await expect(page.locator("#hero-title")).toBeVisible();
    await expect(page.locator("#hero p").first()).toHaveCSS("opacity", "1");

    const introductionReveal = sectionLocator(page, "about-introduction")
      .locator("[data-reveal]")
      .first();

    await expect(introductionReveal).toHaveCSS("opacity", "1");
  });
});
