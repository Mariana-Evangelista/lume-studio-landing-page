import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("homepage visual @visual", async ({ page }) => {
  await page.goto("/");
  await waitForVisualStability(page);
  await expect(page).toHaveScreenshot("homepage.png");
});
