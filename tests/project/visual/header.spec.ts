import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

test("header — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await waitForVisualStability(page);
  await expect(page.locator("#header")).toHaveScreenshot("header.png");
});
