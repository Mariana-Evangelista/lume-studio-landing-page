import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

/**
 * The hero video is decorative and frame-dependent, so the snapshot runs with
 * reduced motion: that swaps in the static poster and also covers the required
 * reduced-motion fallback.
 */
test.use({ reducedMotion: "reduce" });

test("hero — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await waitForVisualStability(page);
  await expect(page.locator("#hero")).toHaveScreenshot("hero.png");
});
