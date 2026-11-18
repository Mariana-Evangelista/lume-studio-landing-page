import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

test.use({ reducedMotion: "reduce" });

test("faq — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await page.locator("#faq").scrollIntoViewIfNeeded();

  // Fixed page chrome would otherwise be painted against the scroll offset.
  await page.evaluate(() => {
    for (const selector of ["body > header", 'body > a[href="#main"]']) {
      const element = document.querySelector<HTMLElement>(selector);
      if (element) element.style.display = "none";
    }
  });

  await waitForVisualStability(page);
  await expect(page.locator("#faq")).toHaveScreenshot("faq.png", {
    timeout: 15_000,
  });
});
