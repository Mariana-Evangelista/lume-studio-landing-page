import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("homepage visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const hero = page.locator("#hero");
  await expect(hero).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });

  await page.evaluate(() => {
    const video = document.querySelector<HTMLVideoElement>("[data-hero-video]");
    if (!video) return;
    video.pause();
    video.currentTime = 0;
  });

  await waitForVisualStability(page);
  await expect(page).toHaveScreenshot("homepage.png", { animations: "disabled" });
});
