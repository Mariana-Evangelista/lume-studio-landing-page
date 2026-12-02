import { test, expect } from "@playwright/test";
import { indexPageCopy } from "../../../src/static-data";
import { waitForVisualStability } from "../../utils/stability";

const faqCopy = indexPageCopy.faq;

test("faq visual @visual", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator("#faq");
  const buttons = section.locator("[data-faq-btn]");
  const firstButton = buttons.first();
  const secondButton = buttons.nth(1);

  await expect(buttons).toHaveCount(faqCopy.faq.length);
  await expect(firstButton).toHaveAttribute("aria-expanded", "true");
  await expect(secondButton).toHaveAttribute("aria-expanded", "false");

  await secondButton.click();
  await expect(secondButton).toHaveAttribute("aria-expanded", "true");
  await expect(firstButton).toHaveAttribute("aria-expanded", "false");

  const secondPanelId = await secondButton.getAttribute("aria-controls");
  expect(secondPanelId).toBeTruthy();
  await expect(section.locator(`#${secondPanelId}`)).toHaveAttribute("aria-hidden", "false");

  await secondButton.click();
  await expect(secondButton).toHaveAttribute("aria-expanded", "false");
  await expect(section.locator(`#${secondPanelId}`)).toHaveAttribute("aria-hidden", "true");

  await firstButton.click();
  await expect(firstButton).toHaveAttribute("aria-expanded", "true");
  const heading = section.getByRole("heading", { name: faqCopy.headline });
  await expect(heading).toBeVisible();
  await expect(section.getByText(faqCopy.faq[0].answer, { exact: true })).toBeVisible();

  const revealTargets = section.locator("[data-reveal]");

  for (let index = 0; index < (await revealTargets.count()); index += 1) {
    await revealTargets.nth(index).scrollIntoViewIfNeeded();
  }

  await expect(revealTargets.first()).toHaveClass(/is-revealed/);
  await expect(revealTargets.last()).toHaveClass(/is-revealed/);

  await page.evaluate(() => {
    for (const node of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (node.closest("#faq")) continue;
      const { position } = window.getComputedStyle(node);
      if (position === "fixed" || position === "sticky") {
        node.style.visibility = "hidden";
      }
    }

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

  await page.mouse.move(0, 0);
  await heading.hover();
  await expect(section.locator("[data-faq-question]").first()).not.toHaveCSS(
    "text-decoration-line",
    "underline",
  );

  await waitForVisualStability(page);

  await expect(section).toHaveScreenshot("faq.png", { animations: "disabled" });
});
