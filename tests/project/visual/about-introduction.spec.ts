import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

test("about introduction — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await waitForVisualStability(page);
  await expect(page.locator("#about-introduction")).toHaveScreenshot(
    "about-introduction.png",
  );
});
