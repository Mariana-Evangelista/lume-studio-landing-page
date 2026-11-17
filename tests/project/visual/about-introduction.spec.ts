import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

test("about introduction — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");

  // The page grew past this section, so the screenshot's implicit scroll offset
  // is no longer stable. Align the section and remove fixed chrome that would
  // otherwise be composited into the capture.
  await page.evaluate(() => {
    for (const selector of ["body > header", 'body > a[href="#main"]']) {
      document.querySelector(selector)?.remove();
    }
    document
      .querySelector("#about-introduction")
      ?.scrollIntoView({ block: "start" });
  });

  await waitForVisualStability(page);
  await expect(page.locator("#about-introduction")).toHaveScreenshot(
    "about-introduction.png",
  );
});
