import { test, expect } from "@playwright/test";
import { revealSection } from "../../utils/motion";
import { waitForVisualStability } from "../../utils/stability";

test("about introduction visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-introduction");

  await revealSection(page, "about-introduction");
  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("about-introduction.png", { animations: "disabled" });
});
