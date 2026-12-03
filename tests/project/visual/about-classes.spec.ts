import { test, expect } from "@playwright/test";
import { revealSection } from "../../utils/motion";
import { waitForVisualStability } from "../../utils/stability";

test("about classes visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-classes");

  await revealSection(page, "about-classes");

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#about-classes")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }
  });

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("about-classes.png", { animations: "disabled" });
});
