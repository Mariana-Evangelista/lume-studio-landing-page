import { test, expect } from "@playwright/test";
import { revealSection } from "../../utils/motion";
import { waitForVisualStability } from "../../utils/stability";

test("pricing visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#pricing");

  await revealSection(page, "pricing");

  await expect(section.locator("[data-plan-amount]").first()).toHaveCSS("opacity", "1");

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#pricing")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }
  });

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("pricing.png", { animations: "disabled" });
});
