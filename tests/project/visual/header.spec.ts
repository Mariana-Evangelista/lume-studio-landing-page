import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("header visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await waitForVisualStability(page);
  await expect(page.locator("#header")).toHaveScreenshot("header.png", {
    animations: "disabled",
  });
});
