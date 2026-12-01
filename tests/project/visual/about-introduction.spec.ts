import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("about introduction visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-introduction");
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator("[data-reveal]").first()).toHaveClass(/is-revealed/);
  await expect(section.locator("[data-drift]").first()).toHaveClass(/is-drifted/);
  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("about-introduction.png", { animations: "disabled" });
});
