import { expect, test } from "@playwright/test";
import { gotoPage } from "../../utils/navigation";
import { waitForVisualStability } from "../../utils/stability";

// The page now contains the decorative hero video. Reduced motion keeps the
// static poster in place so the full-page snapshot stays deterministic.
test.use({ reducedMotion: "reduce" });

test("homepage — visual @visual", async ({ page }) => {
  await gotoPage(page, "/");
  await waitForVisualStability(page);
  await expect(page).toHaveScreenshot("homepage.png");
});
