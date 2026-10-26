import { test, expect } from "@playwright/test";

const expected = {
  title: "ACME — Build faster",
  description: "The platform for teams that want to deliver faster.",
  robots: "index,follow",
};

test("foundation metadata, tokens, and document language", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto("/");

  await expect(page).toHaveTitle(expected.title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    expected.description,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    expected.robots,
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  const tokens = await page.evaluate(() => {
    const styles = getComputedStyle(document.documentElement);

    return {
      brandPrimary: styles.getPropertyValue("--color-brand-primary").trim(),
      surface: styles.getPropertyValue("--color-surface").trim(),
      fontSans: styles.getPropertyValue("--font-sans").trim(),
    };
  });

  expect(tokens.brandPrimary.toLowerCase()).toBe("#2563eb");
  expect(tokens.surface.toLowerCase()).toBe("#ffffff");
  expect(tokens.fontSans.toLowerCase()).toContain("inter");

  expect(consoleErrors).toHaveLength(0);
});
