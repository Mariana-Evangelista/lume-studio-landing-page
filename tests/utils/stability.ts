
import type { Page } from "@playwright/test";


export async function waitForVisualStability(page: Page): Promise<void> {

  await page.evaluate(() => document.fonts.ready);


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