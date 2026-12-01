import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("about classes visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-classes");
  const revealTargets = section.locator("[data-reveal]");

  for (let index = 0; index < (await revealTargets.count()); index += 1) {
    await revealTargets.nth(index).scrollIntoViewIfNeeded();
  }

  await expect(revealTargets.last()).toHaveClass(/is-revealed/);
  await expect(section.locator("[data-drift]").first()).toHaveClass(/is-drifted/);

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
