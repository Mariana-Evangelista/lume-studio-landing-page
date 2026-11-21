import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import { gotoPage } from "../../utils/navigation";

interface HeaderCopy {
  cta: string;
  mobileMenu: { openLabel: string; cta: string; items: string[] };
}

interface HeroCopy {
  mainText: string;
  actions: { primaryCta: string; secondaryCta: string };
}

interface FooterCopy {
  contact: { cta: string };
}

const sections = pageSpec.content.sections;

const copyOf = (id: string): Record<string, unknown> => {
  const section = sections.find((entry) => entry.id === id);
  if (!section) {
    throw new Error(`page-spec.json is missing the "${id}" section.`);
  }
  return section.copy as Record<string, unknown>;
};

const headerCopy = copyOf("header") as unknown as HeaderCopy;
const heroCopy = copyOf("hero") as unknown as HeroCopy;
const footerCopy = copyOf("footer") as unknown as FooterCopy;
const pricingCopy = copyOf("pricing") as unknown as { plans: unknown[] };

const bookingAction = pageSpec.behaviors.find(({ id }) => id === "booking-cta")?.action;
const bookingUrl = bookingAction?.match(/https?:\/\/[^\s"']+/)?.[0]?.replace(/[.,;:]+$/, "");

if (!bookingUrl) {
  throw new Error("page-spec.json booking-cta behavior must declare the booking URL.");
}

const bodySectionIds = sections
  .map(({ id }) => id)
  .filter((id) => id !== "header" && id !== "footer");

test("home — sections render once in PageSpec order", async ({ page }) => {
  await gotoPage(page, "/");

  for (const selector of pageSpec.acceptance.requiredSelectors) {
    const locator = page.locator(selector);
    if (selector === "[data-booking-cta]") {
      // The same booking action is intentionally repeated, so presence is the requirement.
      expect(await locator.count()).toBeGreaterThan(0);
      continue;
    }
    await expect(locator, `selector ${selector}`).toHaveCount(1);
  }

  const tagOrder = await page.evaluate(() =>
    Array.from(document.body.querySelectorAll("header, main, footer")).map((element) =>
      element.tagName.toLowerCase(),
    ),
  );
  expect(tagOrder).toEqual(["header", "main", "footer"]);

  const renderedOrder = await page
    .locator("main section[id]")
    .evaluateAll((elements) => elements.map((element) => element.id));
  expect(renderedOrder).toEqual(bodySectionIds);
});

test("home — one booking action repeated across header, hero, pricing and footer", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const headerCta = page.locator("header [data-booking-cta]").first();
  await expect(headerCta).toHaveCount(1);
  await expect(headerCta).toHaveText(headerCopy.cta);
  await expect(headerCta).toHaveAttribute("href", bookingUrl);

  const mobileCta = page.locator("#mobile-menu [data-booking-cta]");
  await expect(mobileCta).toHaveCount(1);
  await expect(mobileCta).toHaveText(headerCopy.mobileMenu.cta);
  await expect(mobileCta).toHaveAttribute("href", bookingUrl);

  const heroCta = page.locator("#hero [data-booking-cta]");
  await expect(heroCta).toHaveCount(1);
  await expect(heroCta).toHaveText(heroCopy.actions.primaryCta);
  await expect(heroCta).toHaveAttribute("href", bookingUrl);

  const footerCta = page.locator("footer [data-booking-cta]");
  await expect(footerCta).toHaveCount(1);
  await expect(footerCta).toHaveText(footerCopy.contact.cta);
  await expect(footerCta).toHaveAttribute("href", bookingUrl);

  const pricingCtas = page.locator("#pricing [data-booking-cta]");
  await expect(pricingCtas).toHaveCount(pricingCopy.plans.length);
  const pricingDestinations = await pricingCtas.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(new Set(pricingDestinations)).toEqual(new Set([bookingUrl]));

  const allDestinations = await page
    .locator("a[data-booking-cta]")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(allDestinations.length).toBeGreaterThanOrEqual(6);
  expect(new Set(allDestinations)).toEqual(new Set([bookingUrl]));

  const secondaryAction = page
    .locator("#hero")
    .getByRole("link", { name: heroCopy.actions.secondaryCta, exact: true });
  await expect(secondaryAction).toHaveAttribute("href", "#about-introduction");
  await expect(secondaryAction).not.toHaveAttribute("data-booking-cta", /.*/);
});

test("home — hero promise and booking CTA fit the first mobile viewport", async ({ page }) => {
  const viewport = { width: 390, height: 844 };
  await page.setViewportSize(viewport);
  await gotoPage(page, "/");

  await expect(page.locator("#hero-title")).toBeVisible();
  await expect(page.locator("header [data-booking-cta]").first()).toBeVisible();

  const heroCta = page.locator("#hero [data-booking-cta]");
  await expect(heroCta).toBeVisible();
  const box = await heroCta.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);

  await page.getByRole("button", { name: headerCopy.mobileMenu.openLabel }).click();
  const pricingLink = page.locator("#mobile-menu a[href='#pricing']");
  await expect(pricingLink).toBeVisible();
  await expect(pricingLink).toHaveText(headerCopy.mobileMenu.items[7]);
  await pricingLink.click();
  await expect(page.locator("#pricing")).toBeInViewport();
});
