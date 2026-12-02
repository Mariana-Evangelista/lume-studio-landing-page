import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, openIndexPage } from "./support";

test("renders without console errors or horizontal overflow", async ({ page }) => {
  const consoleErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await openIndexPage(page);

  await expect(page.locator("h1").first()).toBeVisible();
  expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toHaveLength(0);

  await expectNoHorizontalOverflow(page);
});
