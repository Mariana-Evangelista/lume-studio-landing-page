import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import type { FooterCopy } from "../../../src/types/page-spec";
import { gotoPage } from "../../utils/navigation";

const section = pageSpec.content.sections.find(({ id }) => id === "footer");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isFooterCopy = (candidate: unknown): candidate is FooterCopy => {
  if (!isRecord(candidate)) return false;

  const { studioLinks, aboutLinks, contact, legalLinks } = candidate;

  return (
    typeof candidate.brand === "string" &&
    typeof candidate.promise === "string" &&
    typeof candidate.copyright === "string" &&
    Array.isArray(legalLinks) &&
    legalLinks.every((label) => typeof label === "string") &&
    isRecord(studioLinks) &&
    typeof studioLinks.heading === "string" &&
    Array.isArray(studioLinks.items) &&
    isRecord(aboutLinks) &&
    typeof aboutLinks.heading === "string" &&
    Array.isArray(aboutLinks.items) &&
    isRecord(contact) &&
    typeof contact.heading === "string" &&
    Array.isArray(contact.socialLinks) &&
    contact.socialLinks.every((label) => typeof label === "string") &&
    typeof contact.email === "string" &&
    typeof contact.instagram === "string" &&
    typeof contact.cta === "string"
  );
};

const candidate = section?.copy;

if (!isFooterCopy(candidate)) {
  throw new Error("Footer copy is missing from the PageSpec");
}

const copy = candidate;

const bookingBehavior = pageSpec.behaviors.find(
  ({ id }) => id === "booking-cta",
);

const bookingUrl = bookingBehavior?.action
  .match(/https?:\/\/[^\s"']+/)?.[0]
  .replace(/[.,;:]+$/, "");

if (!bookingUrl) {
  throw new Error("Booking CTA destination is missing from the PageSpec");
}

test("footer — navigation, contact and booking", async ({ page }) => {
  await gotoPage(page, "/");

  const root = page.locator("#footer");
  await root.scrollIntoViewIfNeeded();

  await expect(root.getByRole("img", { name: copy.brand })).toBeVisible();
  await expect(root).toContainText(copy.promise);

  const groups = [
    {
      heading: copy.studioLinks.heading,
      items: copy.studioLinks.items,
    },
    {
      heading: copy.aboutLinks.heading,
      items: copy.aboutLinks.items,
    },
  ];

  for (const group of groups) {
    await expect(
      root.getByRole("heading", { level: 2, name: group.heading }),
    ).toBeVisible();
  }

  const studioAnchors = [
    "#hero",
    "#pricing",
    "#faq",
    "#visit-details",
  ] as const;
  const aboutAnchors = [
    "#about-introduction",
    "#about-classes",
    "#about-first-visit",
    "#about-instructors",
    "#about-testimonials",
  ] as const;

  const links = [
    ...copy.studioLinks.items.map((label, index) => ({
      label,
      href: studioAnchors[index],
    })),
    ...copy.aboutLinks.items.map((label, index) => ({
      label,
      href: aboutAnchors[index],
    })),
  ];

  for (const { label, href } of links) {
    await expect(
      root.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("href", href);
    await expect(page.locator(href)).toHaveCount(1);
  }

  await expect(
    root.getByRole("link", { name: copy.contact.email, exact: true }),
  ).toHaveAttribute("href", `mailto:${copy.contact.email}`);

  const instagramProfile = `https://www.instagram.com/${copy.contact.instagram.replace(/^@/, "")}/`;
  await expect(
    root.getByRole("link", { name: copy.contact.instagram, exact: true }),
  ).toHaveAttribute("href", instagramProfile);

  for (const [index, label] of copy.contact.socialLinks.entries()) {
    const social = root.getByRole("link", { name: label, exact: true });
    await expect(social).toBeVisible();

    if (index === 0) {
      await expect(social).toHaveAttribute("href", instagramProfile);
    } else {
      await expect(social).toHaveAttribute("aria-disabled", "true");
      await expect(social).not.toHaveAttribute("href");
    }
  }

  const bookingCta = root.getByRole("link", {
    name: copy.contact.cta,
    exact: true,
  });
  await expect(bookingCta).toHaveAttribute("href", bookingUrl);
  await expect(bookingCta).toHaveAttribute("data-booking-cta", "");

  await expect(root).toContainText(copy.copyright);

  for (const label of copy.legalLinks) {
    await expect(root.getByText(label, { exact: true })).toBeVisible();
    await expect(
      root.getByRole("link", { name: label, exact: true }),
    ).toHaveCount(0);
  }
});

test("footer — four columns collapse to two and one", async ({ page }) => {
  await gotoPage(page, "/");

  const grid = page.locator("#footer > div > div").first();
  const columns = await grid.evaluate((element) => {
    const template = getComputedStyle(element).gridTemplateColumns;
    return template.split(" ").filter(Boolean).length;
  });

  const width = page.viewportSize()?.width ?? 0;
  const expected = width >= 1024 ? 4 : width >= 768 ? 2 : 1;

  expect(columns).toBe(expected);
});
