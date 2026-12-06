import { expect, test } from "@playwright/test";
import { indexPageCopy } from "../../../src/static-data";
import { openIndexPage } from "./support";

test("faq opens the first question and keeps a single disclosure open", async ({ page }) => {
  await openIndexPage(page);

  const rows = page.locator("[data-faq-row]");
  const firstRow = rows.first();
  const firstButton = firstRow.locator("[data-faq-btn]");
  const firstEntry = indexPageCopy.faq.faq[0]!;
  const secondEntry = indexPageCopy.faq.faq[1]!;

  await expect(rows).toHaveCount(indexPageCopy.faq.faq.length);
  await expect(firstButton).toContainText(firstEntry.question);
  await expect(firstButton).toHaveAttribute("aria-expanded", "true");
  await expect(firstRow).toHaveAttribute("data-open", "true");
  await expect(firstRow.locator("[data-faq-panel]")).toHaveAttribute("aria-hidden", "false");
  await expect(firstRow.locator("[data-faq-panel]")).toContainText(firstEntry.answer);

  const secondRow = rows.nth(1);
  const secondButton = secondRow.locator("[data-faq-btn]");

  await secondButton.scrollIntoViewIfNeeded();
  await secondButton.click();

  await expect(secondButton).toContainText(secondEntry.question);
  await expect(secondButton).toHaveAttribute("aria-expanded", "true");
  await expect(secondRow).toHaveAttribute("data-open", "true");
  await expect(secondRow.locator("[data-faq-panel]")).toHaveAttribute("aria-hidden", "false");
  await expect(secondRow.locator("[data-faq-panel]")).toContainText(secondEntry.answer);

  await expect(firstButton).toHaveAttribute("aria-expanded", "false");
  await expect(firstRow).toHaveAttribute("data-open", "false");
  await expect(firstRow.locator("[data-faq-panel]")).toHaveAttribute("aria-hidden", "true");
});

test("faq buttons control their answer panels", async ({ page }) => {
  await openIndexPage(page);

  const buttons = page.locator("[data-faq-btn]");
  const count = await buttons.count();

  expect(count).toBe(indexPageCopy.faq.faq.length);

  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    const controls = await button.getAttribute("aria-controls");

    expect(controls).toBeTruthy();
    await expect(page.locator(`#${controls}`)).toHaveAttribute("data-faq-panel", "");
  }
});

test("faq responds to the keyboard", async ({ page }) => {
  await openIndexPage(page);

  const rows = page.locator("[data-faq-row]");
  const thirdButton = page.locator("[data-faq-btn]").nth(2);

  await thirdButton.scrollIntoViewIfNeeded();
  await thirdButton.focus();
  await page.keyboard.press("Enter");

  await expect(thirdButton).toHaveAttribute("aria-expanded", "true");
  await expect(rows.nth(2)).toHaveAttribute("data-open", "true");
  await expect(rows.first()).toHaveAttribute("data-open", "false");
});
