import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("about testimonials visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-testimonials");
  const revealTargets = section.locator("[data-reveal]");

  for (let index = 0; index < (await revealTargets.count()); index += 1) {
    await revealTargets.nth(index).scrollIntoViewIfNeeded();
  }

  await expect(revealTargets.first()).toHaveClass(/is-revealed/);
  await expect(revealTargets.last()).toHaveClass(/is-revealed/);

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#about-testimonials")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }
  });

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("about-testimonials.png", { animations: "disabled" });
});
