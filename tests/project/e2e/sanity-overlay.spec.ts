import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import { gotoPage } from "../../utils/navigation";

/**
 * The PageSpec still carries REPLACE_WITH_* Sanity placeholders, so the
 * overlay must resolve to defaults: no CMS request and no server credential in
 * the delivered document or its scripts.
 */
test("sanity overlay — placeholder credentials keep PageSpec defaults", async ({
  page,
}) => {
  const sanityRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("sanity.io")) sanityRequests.push(request.url());
  });

  await gotoPage(page, "/");

  const headerSection = pageSpec.content.sections.find(
    ({ id }) => id === "header",
  );
  const brand = headerSection?.copy.brand;
  if (typeof brand !== "string") {
    throw new Error("Header brand copy is missing from the PageSpec");
  }

  await expect(page.locator("header img").first()).toHaveAttribute(
    "alt",
    brand,
  );
  expect(sanityRequests).toEqual([]);

  const document = await page.content();
  expect(document).not.toContain("SANITY_READ_TOKEN");
  expect(document).not.toContain("REPLACE_WITH_SANITY_PROJECT_ID");
});
