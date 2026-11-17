import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

test.use({ reducedMotion: "reduce" });

test("about first visit — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await page.locator("#about-first-visit").scrollIntoViewIfNeeded();

  // Fixed page chrome would otherwise be painted against the scroll offset,
  // making the section capture vary between retries on small viewports.
  await page.evaluate(() => {
    for (const selector of ["body > header", 'body > a[href="#main"]']) {
      const element = document.querySelector<HTMLElement>(selector);
      if (element) element.style.display = "none";
    }
  });

  await waitForVisualStability(page);
  await expect(page.locator("#about-first-visit")).toHaveScreenshot(
    "about-first-visit.png",
    { timeout: 15_000 },
  );
});
