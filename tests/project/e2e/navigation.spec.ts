import { expect, test } from "@playwright/test";
import { indexPageCopy, shellCopy } from "../../../src/static-data";
import { openIndexPage } from "./support";

const headerLabels = indexPageCopy.header.labels;

test("skip link points at the main landmark and responds to the keyboard", async ({ page }) => {
  await openIndexPage(page);

  const skipLink = page.locator('a[href="#main"]').first();

  await expect(page.locator('a[href="#main"]')).toHaveCount(1);
  await expect(skipLink).toContainText(shellCopy.skipToContent);
  await expect(page.locator("#main")).toHaveCount(1);

  await skipLink.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("about dropdown opens from the keyboard and closes with escape", async ({ page }) => {
  await openIndexPage(page);

  const toggle = page.locator("[data-about-toggle]");

  if (!(await toggle.isVisible())) {
    test.skip(true, "Primary navigation is hidden at this viewport");
  }

  const panel = page.locator("[data-about-panel]");
  const controls = await toggle.getAttribute("aria-controls");

  expect(controls).toBeTruthy();
  await expect(page.locator(`#${controls}`)).toHaveAttribute("data-about-panel", "");
  await expect(toggle).toContainText(headerLabels.about);
  await expect(panel).toBeHidden();

  await toggle.focus();
  await page.keyboard.press("ArrowDown");

  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("mobile menu opens the navigation panel and restores focus", async ({ page }) => {
  await openIndexPage(page);

  const toggle = page.locator("[data-menu-toggle]");

  if (!(await toggle.isVisible())) {
    test.skip(true, "Mobile menu is hidden at this viewport");
  }

  const header = page.locator("#header");
  const panel = page.locator("[data-mobile-panel]");
  const controls = await toggle.getAttribute("aria-controls");

  expect(controls).toBeTruthy();
  await expect(page.locator(`#${controls}`)).toHaveAttribute("data-mobile-panel", "");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-label", headerLabels.openMenu);
  await expect(panel).toBeHidden();

  await toggle.click();

  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAttribute("aria-label", headerLabels.closeMenu);
  await expect(panel).toBeVisible();
  await expect(header).toHaveAttribute("data-open", "true");

  await page.keyboard.press("Escape");

  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-label", headerLabels.openMenu);
  await expect(panel).toBeHidden();
  await expect(header).toHaveAttribute("data-open", "false");
  await expect(toggle).toBeFocused();
});

test("header keeps the free-class CTA reachable at every viewport", async ({ page }) => {
  await openIndexPage(page);

  const ctaSelector = `a[href="${indexPageCopy.header.cta.href}"]`;
  const viewportWidth = page.viewportSize()?.width ?? 1440;

  if (viewportWidth < 1024) {
    await expect(page.locator(`#header ${ctaSelector}:visible`)).toHaveCount(0);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator(`#header ${ctaSelector}:visible`)).toHaveCount(0);

    await page.locator("[data-menu-toggle]").click();
    const cta = page.locator(`#mobile-menu ${ctaSelector}:visible`).first();
    await expect(cta).toBeVisible();
    await expect(cta).toContainText(indexPageCopy.header.cta.label);
    return;
  }

  const cta = page.locator(`#header ${ctaSelector}:visible`).first();
  await expect(cta).toBeVisible();
  await expect(cta).toContainText(indexPageCopy.header.cta.label);
});

test("header marks the scrolled state after the page moves", async ({ page }) => {
  await openIndexPage(page);

  const header = page.locator("#header");

  await expect(header).toHaveAttribute("data-scrolled", "false");

  await page.evaluate(() => window.scrollTo(0, 400));

  await expect(header).toHaveAttribute("data-scrolled", "true");
});
