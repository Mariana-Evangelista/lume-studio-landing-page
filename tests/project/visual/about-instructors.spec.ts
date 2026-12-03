import { test, expect } from "@playwright/test";
import { revealSection } from "../../utils/motion";
import { waitForVisualStability } from "../../utils/stability";

test("about instructors visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-instructors");

  await revealSection(page, "about-instructors");

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#about-instructors")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }
  });

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("about-instructors.png", { animations: "disabled" });
});
