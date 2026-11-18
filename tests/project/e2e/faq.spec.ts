import { expect, test, type Locator } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import type { FaqCopy } from "../../../src/types/page-spec";
import { gotoPage } from "../../utils/navigation";

const section = pageSpec.content.sections.find(({ id }) => id === "faq");

const isFaqCopy = (candidate: unknown): candidate is FaqCopy => {
  if (!candidate || typeof candidate !== "object") return false;

  const value = candidate as Record<string, unknown>;
  return (
    typeof value.eyebrow === "string" &&
    typeof value.heading === "string" &&
    typeof value.intro === "string" &&
    Array.isArray(value.items) &&
    value.items.length === 7
  );
};

const candidate = section?.copy;

if (!isFaqCopy(candidate)) {
  throw new Error("FAQ copy is missing from the PageSpec");
}

const copy = candidate;
const email = copy.intro.match(
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,
)?.[0];

if (!email) {
  throw new Error("FAQ intro is missing the studio email in the PageSpec");
}

/** The island marks itself ready after hydration so interactions never race it. */
const waitForAccordion = async (root: Locator): Promise<void> => {
  await expect(root.locator("[data-faq-accordion]")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
};

test("faq — heading, mailto intro and seven collapsed disclosures", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#faq");
  await root.scrollIntoViewIfNeeded();

  await expect(
    root.getByRole("heading", { level: 2, name: copy.heading }),
  ).toBeVisible();
  await expect(root).toContainText(copy.eyebrow);
  await expect(root.locator("p").filter({ hasText: email })).toContainText(
    copy.intro,
  );

  const emailLink = root.getByRole("link", { name: email });
  await expect(emailLink).toHaveAttribute("href", `mailto:${email}`);

  const triggers = root.locator("[data-accordion-trigger]");
  await expect(triggers).toHaveCount(copy.items.length);

  for (const [index, item] of copy.items.entries()) {
    const trigger = triggers.nth(index);

    await expect(trigger).toHaveJSProperty("tagName", "BUTTON");
    await expect(trigger).toHaveText(item.question);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    const triggerId = await trigger.getAttribute("id");
    const panelId = await trigger.getAttribute("aria-controls");
    expect(triggerId).toBeTruthy();
    expect(panelId).toBeTruthy();

    await expect(trigger.locator("xpath=ancestor::h3[1]")).toHaveCount(1);

    const panel = root.locator(`#${panelId}`);
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAttribute("role", "region");
    await expect(panel).toHaveAttribute("aria-labelledby", triggerId ?? "");
    await expect(panel).toHaveAttribute("aria-hidden", "true");
    await expect(panel).toContainText(item.answer);
  }
});

test("faq — items toggle independently with click and keyboard", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#faq");
  await root.scrollIntoViewIfNeeded();
  await waitForAccordion(root);

  const triggers = root.locator("[data-accordion-trigger]");
  const panels = root.locator("[data-accordion-panel]");
  const first = triggers.nth(0);
  const second = triggers.nth(1);

  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await expect(panels.nth(0)).toHaveAttribute("aria-hidden", "false");
  await expect(second).toHaveAttribute("aria-expanded", "false");

  await second.click();
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(panels.nth(1)).toHaveAttribute("aria-hidden", "false");
  await expect(first).toHaveAttribute("aria-expanded", "true");

  await first.focus();
  await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("Space");
  await expect(first).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("Tab");
  await expect(second).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(second).toHaveAttribute("aria-expanded", "false");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("faq — disclosure animation is suppressed", async ({ page }) => {
    await gotoPage(page, "/");

    const root = page.locator("#faq");
    await root.scrollIntoViewIfNeeded();
    await waitForAccordion(root);

    const wrapper = root.locator("[data-accordion-panel-wrapper]").first();

    const transitionSeconds = await wrapper.evaluate((element) => {
      const duration = getComputedStyle(element).transitionDuration;
      const value = Number.parseFloat(duration);
      return duration.endsWith("ms") ? value / 1000 : value;
    });

    expect(transitionSeconds).toBeLessThan(0.05);

    await root.locator("[data-accordion-trigger]").first().click();
    await expect(root.locator("[data-accordion-trigger]").first()).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
