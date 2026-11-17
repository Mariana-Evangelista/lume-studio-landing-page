import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

test.use({ reducedMotion: "reduce" });

test("about classes — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await page.locator("#about-classes").scrollIntoViewIfNeeded();

  // This section is taller than the mobile viewport, and fixed page chrome is
  // painted against whichever scroll offset the screenshot uses. Removing it
  // keeps the section capture deterministic instead of stitching in the
  // header at a different height each retry.
  await page.evaluate(() => {
    for (const selector of ["body > header", 'body > a[href="#main"]']) {
      const element = document.querySelector<HTMLElement>(selector);
      if (element) element.style.display = "none";
    }
  });

  await waitForVisualStability(page);
  await expect(page.locator("#about-classes")).toHaveScreenshot(
    "about-classes.png",
    { timeout: 15_000 },
  );
});
