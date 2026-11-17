import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import { PRICING_CAROUSEL_LABELS } from "../../../src/config/pricing";
import type { PricingCopy } from "../../../src/types/page-spec";
import { gotoPage } from "../../utils/navigation";

const section = pageSpec.content.sections.find(({ id }) => id === "pricing");

const isPricingCopy = (candidate: unknown): candidate is PricingCopy => {
  if (!candidate || typeof candidate !== "object") return false;

  const value = candidate as Record<string, unknown>;
  return (
    typeof value.eyebrow === "string" &&
    typeof value.heading === "string" &&
    typeof value.intro === "string" &&
    typeof value.disclaimer === "string" &&
    Array.isArray(value.plans) &&
    value.plans.length === 3
  );
};

const candidate = section?.copy;

if (!isPricingCopy(candidate)) {
  throw new Error("Pricing copy is missing from the PageSpec");
}

const copy = candidate;
const bookingBehavior = pageSpec.behaviors.find(({ id }) => id === "booking-cta");
const bookingUrl = bookingBehavior?.action
  .match(/https?:\/\/\S+/)?.[0]
  ?.replace(/[.,;:]+$/, "");

if (!bookingUrl) {
  throw new Error("Booking destination is missing from the PageSpec");
}

test("pricing — plans, prices and booking CTAs follow the PageSpec", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#pricing");
  await root.scrollIntoViewIfNeeded();

  await expect(
    root.getByRole("heading", { level: 2, name: copy.heading }),
  ).toBeVisible();
  await expect(root).toContainText(copy.intro);

  const cards = root.locator("article");
  await expect(cards).toHaveCount(copy.plans.length);

  for (const [index, plan] of copy.plans.entries()) {
    const card = cards.nth(index);

    await expect(card.locator("h3")).toHaveText(plan.title);
    await expect(card).toContainText(plan.label);
    await expect(card).toContainText(plan.description);
    await expect(card).toContainText(plan.option);
    await expect(card.getByText(plan.price, { exact: true })).toBeVisible();
    await expect(card).toContainText(plan.period);

    if (plan.badge) {
      await expect(card).toContainText(plan.badge);
    }

    const priceStyles = await card
      .getByText(plan.price, { exact: true })
      .evaluate((element) => {
        const styles = getComputedStyle(element);
        return {
          fontFamily: styles.fontFamily,
          fontWeight: Number.parseInt(styles.fontWeight, 10),
          fontStyle: styles.fontStyle,
        };
      });

    expect(priceStyles.fontFamily).toContain("Montserrat");
    expect(priceStyles.fontFamily).not.toContain("Cormorant");
    expect(priceStyles.fontWeight).toBeGreaterThanOrEqual(700);
    expect(priceStyles.fontStyle).toBe("normal");

    const cta = card.locator("[data-booking-cta]");
    await expect(cta).toHaveCount(1);
    await expect(cta).toHaveText(plan.cta);
    await expect(cta).toHaveAttribute("href", bookingUrl);
  }

  const disclaimer = root.getByText(copy.disclaimer, { exact: true });
  await expect(disclaimer).toBeVisible();
  expect(
    await disclaimer.evaluate((element) => getComputedStyle(element).textAlign),
  ).toBe("center");
});

test("pricing — three cards in order with the featured trial in the middle", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#pricing");
  await root.scrollIntoViewIfNeeded();

  const cards = root.locator("article");
  const boxes = await cards.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        background: getComputedStyle(element).backgroundColor,
      };
    }),
  );

  const viewportWidth = page.viewportSize()?.width ?? 0;
  const [smallGroup, trial, privatePlan] = copy.plans;
  const [first, middle, last] = boxes;

  await expect(cards.nth(0)).toContainText(smallGroup.title);
  await expect(cards.nth(1)).toContainText(trial.title);
  await expect(cards.nth(2)).toContainText(privatePlan.title);

  if (viewportWidth >= 1024) {
    expect(Math.abs(first.top - middle.top)).toBeGreaterThan(8);
    expect(middle.top).toBeLessThan(first.top);
    expect(middle.height).toBeGreaterThan(first.height);
    expect(
      Math.abs(first.top + first.height - (middle.top + middle.height)),
    ).toBeLessThanOrEqual(1);
    expect(middle.left).toBeGreaterThan(first.left);
    expect(last.left).toBeGreaterThan(middle.left);
    expect(Math.abs(first.top - last.top)).toBeLessThanOrEqual(1);
    expect(middle.background).not.toBe(first.background);
    await expect(cards.nth(1).getByText(trial.badge ?? "")).toBeVisible();
  } else if (viewportWidth >= 768) {
    // The tablet carousel keeps cards top-aligned and drops the lift.
    expect(Math.abs(first.top - middle.top)).toBeLessThanOrEqual(1);
    expect(middle.left).toBeGreaterThan(first.left);
  } else {
    expect(middle.top).toBeGreaterThan(first.top);
    expect(last.top).toBeGreaterThan(middle.top);
    expect(first.width).toBeLessThan(viewportWidth);
    expect(middle.width).toBeLessThan(viewportWidth);
    expect(last.width).toBeLessThan(viewportWidth);
    expect(Math.abs(first.width - last.width)).toBeLessThanOrEqual(1);
  }
});

test("pricing — tablet carousel steps one card and disables at boundaries", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const viewportWidth = page.viewportSize()?.width ?? 0;
  test.skip(viewportWidth < 768 || viewportWidth >= 1024);

  const root = page.locator("#pricing");
  await root.scrollIntoViewIfNeeded();

  const region = page.locator("#pricing-carousel");
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute("role", "region");
  await expect(region).toHaveAttribute("aria-labelledby", "pricing-title");

  const track = page.locator("#pricing-plans");
  const previous = page.getByRole("button", {
    name: PRICING_CAROUSEL_LABELS.previous,
  });
  const next = page.getByRole("button", { name: PRICING_CAROUSEL_LABELS.next });

  await expect(previous).toBeVisible();
  await expect(next).toBeVisible();
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();

  for (const button of [previous, next]) {
    await expect(button).toHaveAttribute("aria-controls", "pricing-plans");
    const box = await button.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  const before = await track.evaluate((element) => ({
    scrollLeft: element.scrollLeft,
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
    overflowX: getComputedStyle(element).overflowX,
    flexDirection: getComputedStyle(element).flexDirection,
  }));

  expect(before.overflowX).toBe("auto");
  expect(before.flexDirection).toBe("row");
  expect(before.scrollWidth).toBeGreaterThan(before.clientWidth);
  await expect(track).toHaveAttribute("tabindex", "0");

  await next.click();
  await expect.poll(() => track.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await expect(previous).toBeEnabled();

  await expect
    .poll(() => next.isDisabled())
    .toBe(true);

  await previous.click();
  await expect
    .poll(() => track.evaluate((element) => element.scrollLeft))
    .toBeLessThanOrEqual(2);
  await expect(previous).toBeDisabled();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
});
