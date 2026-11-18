import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import type { VisitDetailsCopy } from "../../../src/types/page-spec";
import { gotoPage } from "../../utils/navigation";

const section = pageSpec.content.sections.find(
  ({ id }) => id === "visit-details",
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isVisitDetailsCopy = (candidate: unknown): candidate is VisitDetailsCopy => {
  if (!isRecord(candidate)) return false;

  const { hours, studio, email, instagram, map } = candidate;

  return (
    typeof candidate.eyebrow === "string" &&
    typeof candidate.heading === "string" &&
    typeof candidate.intro === "string" &&
    isRecord(hours) &&
    typeof hours.label === "string" &&
    typeof hours.mondayToFriday === "string" &&
    typeof hours.saturday === "string" &&
    typeof hours.sunday === "string" &&
    isRecord(studio) &&
    typeof studio.label === "string" &&
    typeof studio.address === "string" &&
    typeof studio.note === "string" &&
    isRecord(email) &&
    typeof email.label === "string" &&
    typeof email.value === "string" &&
    isRecord(instagram) &&
    typeof instagram.label === "string" &&
    typeof instagram.value === "string" &&
    isRecord(map) &&
    typeof map.alt === "string" &&
    typeof map.studioLabel === "string" &&
    typeof map.streetLabel === "string" &&
    typeof map.placeholderLabel === "string"
  );
};

const candidate = section?.copy;

if (!isVisitDetailsCopy(candidate)) {
  throw new Error("Visit details copy is missing from the PageSpec");
}

const copy = candidate;

test("visit details — hours, actionable contacts and inline map", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#visit-details");
  await root.scrollIntoViewIfNeeded();

  await expect(
    root.getByRole("heading", { level: 2, name: copy.heading }),
  ).toBeVisible();
  await expect(root).toContainText(copy.intro);
  await expect(root.getByText(copy.eyebrow, { exact: true })).toBeVisible();

  await expect(
    root.getByText(copy.hours.label, { exact: true }),
  ).toBeVisible();
  for (const value of [
    copy.hours.mondayToFriday,
    copy.hours.saturday,
    copy.hours.sunday,
  ]) {
    await expect(root).toContainText(value);
  }

  const address = root.locator("address");
  await expect(address).toBeVisible();
  expect(await address.evaluate((element) => element.textContent)).toBe(
    copy.studio.address,
  );
  expect(
    await address.evaluate((element) => getComputedStyle(element).whiteSpace),
  ).toBe("pre-line");
  await expect(root).toContainText(copy.studio.note);

  await expect(
    root.getByRole("link", { name: copy.email.value }),
  ).toHaveAttribute("href", `mailto:${copy.email.value}`);

  const handle = copy.instagram.value.replace(/^@/, "");
  await expect(
    root.getByRole("link", { name: copy.instagram.value }),
  ).toHaveAttribute("href", `https://www.instagram.com/${handle}/`);

  const map = root.getByRole("img", { name: copy.map.alt });
  await expect(map).toBeVisible();
  expect(await map.evaluate((element) => element.tagName.toLowerCase())).toBe(
    "svg",
  );
  await expect(map).toContainText(copy.map.studioLabel);
  await expect(map).toContainText(copy.map.streetLabel);
  await expect(map).toContainText(copy.map.placeholderLabel);
  expect(
    await map.evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe("rgba(0, 0, 0, 0)");
});
