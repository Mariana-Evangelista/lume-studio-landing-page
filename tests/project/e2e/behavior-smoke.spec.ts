import { test, expect } from "@playwright/test";

const viewports = [
  { name: "desktop", width: 1440, height: 1024 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 375, height: 812 },
];

for (const vp of viewports) {
  test(`behavior smoke — ${vp.name}`, async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/", { waitUntil: "networkidle" });

    expect(consoleErrors, `Console errors em ${vp.name}: ${consoleErrors.join("; ")}`).toHaveLength(
      0,
    );

    await expect(page.locator("h1").first()).toBeVisible();

    const hasHorizontalScroll = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalScroll, `Overflow horizontal em ${vp.name}`).toBe(false);
  });
}
