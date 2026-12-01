import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("hero visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await waitForVisualStability(page);

  const hero = page.locator("#hero");
  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });

  await page.evaluate(() => {
    const video = document.querySelector<HTMLVideoElement>("[data-hero-video]");
    if (!video) return;
    video.pause();
  });

  await expect(hero).toHaveScreenshot("hero.png", { animations: "disabled" });
});

test("hero film paints the poster before the background film loads", async ({ page }) => {
  await page.route("**/*.mp4", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });

  const hero = page.locator("#hero");
  await expect(hero).toHaveAttribute("data-poster", "visible");
  await expect(page.locator("[data-hero-poster]")).toBeVisible();
  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });
});

test("hero film control toggles playback state", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const hero = page.locator("#hero");
  const control = page.locator("[data-hero-video-control]");

  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });

  const wasPaused = (await control.getAttribute("aria-pressed")) === "true";
  await control.click();

  await expect(hero).toHaveAttribute("data-paused", wasPaused ? "false" : "true");
  await expect(control).toHaveAttribute("aria-pressed", wasPaused ? "false" : "true");
});
