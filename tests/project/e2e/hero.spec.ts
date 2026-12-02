import { expect, test } from "@playwright/test";
import { openIndexPage, sectionLocator } from "./support";

test("hero film control pauses and resumes the background video", async ({ page }) => {
  await openIndexPage(page);

  const hero = sectionLocator(page, "hero");
  const control = page.locator("[data-hero-video-control]");

  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });

  const wasPaused = (await control.getAttribute("aria-pressed")) === "true";

  await control.click();

  await expect(hero).toHaveAttribute("data-paused", String(!wasPaused));
  await expect(control).toHaveAttribute("aria-pressed", String(!wasPaused));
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
