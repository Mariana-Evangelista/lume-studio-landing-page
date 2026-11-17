import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import type { AboutTestimonialsCopy } from "../../../src/types/page-spec";
import { gotoPage } from "../../utils/navigation";

const section = pageSpec.content.sections.find(
  ({ id }) => id === "about-testimonials",
);

const isAboutTestimonialsCopy = (
  candidate: unknown,
): candidate is AboutTestimonialsCopy => {
  if (!candidate || typeof candidate !== "object") return false;

  const value = candidate as Record<string, unknown>;
  return (
    typeof value.eyebrow === "string" &&
    typeof value.heading === "string" &&
    typeof value.intro === "string" &&
    typeof value.conceptNote === "string" &&
    Array.isArray(value.quotes) &&
    value.quotes.length === 3
  );
};

const candidate = section?.copy;

if (!isAboutTestimonialsCopy(candidate)) {
  throw new Error("About testimonials copy is missing from the PageSpec");
}

const copy = candidate;
const [leadQuote, ...secondaryQuotes] = copy.quotes;

test("about testimonials — lead quote first with a visible concept label", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#about-testimonials");
  await root.scrollIntoViewIfNeeded();

  await expect(
    root.getByRole("heading", { level: 2, name: copy.heading }),
  ).toBeVisible();
  await expect(root).toContainText(copy.intro);

  const label = root.getByText(copy.conceptNote, { exact: true });
  await expect(label).toBeVisible();
  const labelBox = await label.boundingBox();
  expect(labelBox).not.toBeNull();
  if (labelBox) {
    expect(labelBox.height).toBeGreaterThan(0);
    expect(labelBox.width).toBeGreaterThan(0);
  }

  const quotes = root.locator("figure");
  await expect(quotes).toHaveCount(copy.quotes.length);

  for (const [index, quote] of copy.quotes.entries()) {
    const figure = quotes.nth(index);
    await expect(figure).toContainText(quote.text);
    await expect(figure.locator("figcaption")).toHaveText(quote.attribution);
  }

  const presentation = await quotes.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      const quote = element.querySelector("blockquote");
      const styles = quote ? getComputedStyle(quote) : null;

      return {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        fontFamily: styles?.fontFamily ?? "",
        fontStyle: styles?.fontStyle ?? "",
        fontSize: styles ? Number.parseFloat(styles.fontSize) : 0,
      };
    }),
  );

  // The lead quote is the first figure and spans the full content width.
  const viewportWidth = page.viewportSize()?.width ?? 0;
  if (viewportWidth >= 1024) {
    expect(presentation[0].width).toBeGreaterThan(presentation[1].width);
  } else {
    expect(
      Math.abs(presentation[0].width - presentation[1].width),
    ).toBeLessThanOrEqual(1);
  }
  expect(presentation[1].top).toBeGreaterThan(presentation[0].top);

  for (const quote of presentation) {
    expect(quote.fontStyle).toBe("italic");
    expect(quote.fontFamily).toContain("Cormorant Garamond");
  }

  expect(presentation[0].fontSize).toBeGreaterThan(presentation[1].fontSize);

  if (viewportWidth >= 1024) {
    expect(
      Math.abs(presentation[1].top - presentation[2].top),
    ).toBeLessThanOrEqual(1);
    expect(presentation[2].left).toBeGreaterThan(presentation[1].left);
  } else {
    expect(presentation[2].top).toBeGreaterThan(presentation[1].top);
  }

  // The secondary cards keep the PageSpec order after the lead quote.
  for (const [index, quote] of secondaryQuotes.entries()) {
    await expect(quotes.nth(index + 1)).toContainText(quote.text);
  }

  await expect(quotes.nth(0)).toContainText(leadQuote.text);
});
