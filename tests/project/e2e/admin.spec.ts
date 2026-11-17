import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import { gotoPage } from "../../utils/navigation";

/**
 * The editorial surface is part of `acceptance.routes` but deliberately does
 * not share the landing page shell. This guards that the route resolves and
 * stays out of the index.
 */
test("admin — the Studio route resolves independently", async ({ page }) => {
  const response = await gotoPage(page, "/admin");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(pageSpec.project.name);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex,nofollow",
  );
  await expect(page.locator("body")).toBeVisible();
  await expect(page.locator("#main")).toHaveCount(0);
});
