import { test, expect } from "@playwright/test";

test("template loads without console errors", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto("/");
  await expect(page).toHaveTitle(/Astro/); 
  expect(consoleErrors).toHaveLength(0);
});