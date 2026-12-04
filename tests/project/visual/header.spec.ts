import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("header visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.locator("#hero")).toHaveAttribute("data-poster", "hidden", { timeout: 20000 });

  await page.evaluate(async () => {
    const video = document.querySelector<HTMLVideoElement>("[data-hero-video]");
    if (!video) return;

    video.pause();
    video.currentTime = 0;

    await new Promise<void>((resolve) => {
      if (video.currentTime === 0 && video.readyState >= 2) {
        resolve();
        return;
      }
      video.addEventListener("seeked", () => resolve(), { once: true });
    });
  });

  await waitForVisualStability(page);

  const header = page.locator("#header");
  await expect(header).toHaveScreenshot("header.png", { animations: "disabled" });
});
