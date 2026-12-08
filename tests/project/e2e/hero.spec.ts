import { expect, test } from "@playwright/test";
import { indexPageCopy } from "../../../src/static-data";
import { openIndexPage, sectionLocator } from "./support";

test("hero film control pauses and resumes the background video", async ({ page }) => {
  await openIndexPage(page);

  const hero = sectionLocator(page, "hero");
  const control = page.locator("[data-hero-video-control]");
  const label = page.locator("[data-hero-video-label]");

  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });

  const wasPaused = (await control.getAttribute("aria-pressed")) === "true";
  const shortLabel = (value: string): string => value.split(/\s+/)[0] ?? value;
  const expectedNextLabel = wasPaused
    ? shortLabel(indexPageCopy.hero.filmControl.pauseLabel)
    : shortLabel(indexPageCopy.hero.filmControl.playLabel);
  const expectedNextAria = wasPaused
    ? indexPageCopy.hero.filmControl.pauseLabel
    : indexPageCopy.hero.filmControl.playLabel;

  await control.click();

  await expect(hero).toHaveAttribute("data-paused", String(!wasPaused));
  await expect(control).toHaveAttribute("aria-pressed", String(!wasPaused));
  await expect(control).toHaveAttribute("aria-label", expectedNextAria);
  await expect(label).toHaveText(expectedNextLabel);
});

test("hero states the offer in the support line", async ({ page }) => {
  await openIndexPage(page);

  const hero = sectionLocator(page, "hero");

  await expect(hero).toContainText(indexPageCopy.hero.supportLine);
});

test("hero film stays decorative and outside the tab order", async ({ page }) => {
  await openIndexPage(page);

  const video = page.locator("[data-hero-video]");

  await expect(video).toHaveAttribute("aria-hidden", "true");
  await expect(video).toHaveAttribute("tabindex", "-1");
  await expect(video).not.toHaveAttribute("controls");
});

test("hero poster covers the film until the video paints", async ({ page }) => {
  await page.route("**/*.mp4", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });

  await openIndexPage(page);

  const hero = sectionLocator(page, "hero");

  await expect(hero).toHaveAttribute("data-poster", "visible");
  await expect(page.locator("[data-hero-poster]")).toBeVisible();
  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });
});
