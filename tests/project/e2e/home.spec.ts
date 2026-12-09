import { expect, test } from "@playwright/test";
import { indexPageCopy } from "../../../src/static-data";
import { site } from "../../../src/config/site";
import { waitForVisualStability } from "../../utils/stability";
import {
  expectCompactText,
  expectIndexSectionsRendered,
  expectInternalTargetsResolve,
  expectNoHorizontalOverflow,
  expectSectionSequence,
  openIndexPage,
  siteRoutePaths,
} from "./support";

const sectionHeadings = [
  { selector: "#hero-title", copy: indexPageCopy.hero.headline },
  { selector: "#intro-title", copy: indexPageCopy.aboutIntroduction.headline },
  { selector: "#classes-title", copy: indexPageCopy.aboutClasses.headline },
  { selector: "#first-visit-title", copy: indexPageCopy.aboutFirstVisit.headline },
  { selector: "#instructors-title", copy: indexPageCopy.aboutInstructors.headline },
  { selector: "#testimonials-title", copy: indexPageCopy.aboutTestimonials.headline },
  { selector: "#pricing-title", copy: indexPageCopy.pricing.headline },
  { selector: "#faq-title", copy: indexPageCopy.faq.headline },
  { selector: "#visit-title", copy: indexPageCopy.visitDetails.headline },
] as const;

test("serves every acceptance route", async ({ page }) => {
  expect(siteRoutePaths.length).toBeGreaterThan(0);

  for (const routePath of siteRoutePaths) {
    const response = await page.goto(routePath, { waitUntil: "domcontentloaded" });

    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});

test("publishes the configured document metadata", async ({ page }) => {
  await openIndexPage(page);

  await expect(page).toHaveTitle(site.title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    site.description,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", site.robots);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", site.url);
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(3);
});

test("renders every section in the configured order", async ({ page }) => {
  await openIndexPage(page);

  await expectIndexSectionsRendered(page);
  await expectSectionSequence(page);
});

test("renders each section heading from the static copy", async ({ page }) => {
  await openIndexPage(page);

  for (const heading of sectionHeadings) {
    await expectCompactText(page.locator(heading.selector), heading.copy);
  }
});

test("renders header and footer copy from the static data", async ({ page }) => {
  await openIndexPage(page);

  const header = page.locator("#header");
  const footer = page.locator("#footer");
  const emailLink = indexPageCopy.footer.contacts.email;

  await expect(header).toContainText(indexPageCopy.header.items[0]!.title);
  await expect(header).toContainText(indexPageCopy.header.cta.label);
  await expect(footer).toContainText(indexPageCopy.footer.paragraphs[1]!);
  await expect(footer).toContainText(indexPageCopy.footer.paragraphs[2]!);
  await expect(footer).toContainText(emailLink.label);
});

test("resolves every in-page anchor to a rendered target", async ({ page }) => {
  await openIndexPage(page);

  await expectInternalTargetsResolve(page);
});

test("avoids horizontal overflow at the active viewport", async ({ page }) => {
  await openIndexPage(page);
  await waitForVisualStability(page);

  await expectNoHorizontalOverflow(page);
});
