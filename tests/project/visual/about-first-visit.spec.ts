import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("about first visit visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#about-first-visit");
  const revealTargets = section.locator("[data-reveal]");

  const count = await revealTargets.count();

  for (let index = 0; index < count; index += 1) {
    const target = revealTargets.nth(index);
    await target.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(target).toHaveClass(/is-revealed/);
  }

  await expect(revealTargets.first()).toHaveClass(/is-revealed/);
  await expect(revealTargets.last()).toHaveClass(/is-revealed/);

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#about-first-visit")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }
  });

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("about-first-visit.png", { animations: "disabled" });
});
