import { test, expect } from "@playwright/test";
import { revealSection } from "../../utils/motion";
import { waitForVisualStability } from "../../utils/stability";

test("visit details visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#visit-details");

  await revealSection(page, "visit-details");

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#visit-details")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }
  });

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("visit-details.png", { animations: "disabled" });
});
