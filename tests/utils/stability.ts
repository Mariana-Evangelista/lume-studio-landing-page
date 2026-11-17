
import type { Page } from "@playwright/test";


export async function waitForVisualStability(page: Page): Promise<void> {

  await page.evaluate(() => document.fonts.ready);

  // Viewport captures still wait on every image, so below-the-fold lazy images
  // would otherwise never resolve and stall the wait.
  await page.evaluate(() => {
    for (const image of Array.from(document.images)) {
      if (image.loading === "lazy") image.loading = "eager";
    }
  });

  await page.waitForFunction(() => {
    return Array.from(document.images).every(
      (img) => img.complete && img.naturalWidth > 0,
    );
  });

  try {
    await page.waitForLoadState("networkidle", { timeout: 5000 });
  } catch {
    void 0
  }
}