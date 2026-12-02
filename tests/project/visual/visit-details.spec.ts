import { test, expect } from "@playwright/test";
import { waitForVisualStability } from "../../utils/stability";

test("visit details visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#visit-details");
  const revealTargets = section.locator("[data-reveal]");
  const driftTarget = section.locator("[data-drift]");

  for (let index = 0; index < (await revealTargets.count()); index += 1) {
    await revealTargets
      .nth(index)
      .evaluate((node) => node.scrollIntoView({ block: "center", behavior: "auto" }));
  }

  await driftTarget.scrollIntoViewIfNeeded();

  await expect(revealTargets.first()).toHaveClass(/is-revealed/);
  await expect(revealTargets.last()).toHaveClass(/is-revealed/);
  await expect(driftTarget).toHaveClass(/is-drifted/);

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
