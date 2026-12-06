import { expect, test } from "@playwright/test";
import { openIndexPage } from "./support";

function readAlpha(color: string): number {
  const functional = color.match(/\/\s*([0-9.]+)\s*\)/);
  if (functional) return Number.parseFloat(functional[1]!);

  const legacy = color.match(/rgba?\([^)]*,\s*([0-9.]+)\s*\)/);
  if (legacy && color.startsWith("rgba")) return Number.parseFloat(legacy[1]!);

  return 1;
}

test("pricing muted labels keep the AA contrast tone", async ({ page }) => {
  await openIndexPage(page);

  const labels = page.locator("#pricing [data-plan-period], #pricing [data-pricing-eyebrow]");
  const count = await labels.count();

  expect(count).toBeGreaterThan(0);

  for (let index = 0; index < count; index += 1) {
    const color = await labels.nth(index).evaluate((node) => getComputedStyle(node).color);

    expect(readAlpha(color), color).toBeGreaterThanOrEqual(0.65);
  }
});
