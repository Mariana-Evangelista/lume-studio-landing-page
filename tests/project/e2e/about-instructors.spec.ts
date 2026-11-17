import { expect, test } from "@playwright/test";
import pageSpec from "../../../page-spec.json" with { type: "json" };
import type { AboutInstructorsCopy } from "../../../src/types/page-spec";
import { gotoPage } from "../../utils/navigation";

const section = pageSpec.content.sections.find(
  ({ id }) => id === "about-instructors",
);

const isAboutInstructorsCopy = (
  candidate: unknown,
): candidate is AboutInstructorsCopy => {
  if (!candidate || typeof candidate !== "object") return false;

  const value = candidate as Record<string, unknown>;
  return (
    typeof value.eyebrow === "string" &&
    typeof value.heading === "string" &&
    typeof value.intro === "string" &&
    Array.isArray(value.instructors) &&
    value.instructors.length === 2
  );
};

const candidate = section?.copy;

if (!isAboutInstructorsCopy(candidate)) {
  throw new Error("About instructors copy is missing from the PageSpec");
}

const copy = candidate;

/**
 * Identity-to-file mapping confirmed against the prototypes: the founder
 * portrait shows Emily seated on a mat and the senior portrait shows James by
 * the rail. The component binds portraits by instructor name, never by array
 * order, so this test guards against a silent swap.
 */
const portraitFileByInstructor: Readonly<Record<string, string>> = {
  "Emily Carter": "instructor-founder",
  "James Brooks": "instructor-senior",
};

test("about instructors — two confirmed profiles with square portraits", async ({
  page,
}) => {
  await gotoPage(page, "/");

  const root = page.locator("#about-instructors");
  await root.scrollIntoViewIfNeeded();

  await expect(
    root.getByRole("heading", { level: 2, name: copy.heading }),
  ).toBeVisible();
  await expect(root).toContainText(copy.intro);

  const cards = root.locator("article");
  await expect(cards).toHaveCount(copy.instructors.length);

  for (const [index, instructor] of copy.instructors.entries()) {
    const card = cards.nth(index);

    await expect(card.getByRole("heading", { level: 3 })).toHaveText(
      instructor.name,
    );
    await expect(card).toContainText(instructor.role);
    await expect(card).toContainText(instructor.bio);

    const portrait = card.getByRole("img", { name: instructor.imageAlt });
    await expect(portrait).toBeVisible();
    await expect(portrait).toHaveAttribute(
      "src",
      new RegExp(portraitFileByInstructor[instructor.name]),
    );

    const bounds = await portrait.boundingBox();
    expect(bounds).not.toBeNull();
    if (bounds) {
      expect(Math.abs(bounds.width - bounds.height)).toBeLessThanOrEqual(1);
    }

    const presentation = await portrait.evaluate((element) => {
      const styles = getComputedStyle(element);
      return {
        objectFit: styles.objectFit,
        filter: styles.filter,
        transform: styles.transform,
      };
    });

    expect(presentation.objectFit).toBe("cover");
    expect(presentation.filter).toBe("none");
    expect(presentation.transform).toBe("none");
  }

  const cardRects = await cards.evaluateAll((elements) =>
    elements.map((element) => {
      const { top, left } = element.getBoundingClientRect();
      return { top, left };
    }),
  );

  const isTwoColumn = (page.viewportSize()?.width ?? 0) >= 768;
  if (isTwoColumn) {
    expect(Math.abs(cardRects[0].top - cardRects[1].top)).toBeLessThanOrEqual(1);
    expect(cardRects[1].left).toBeGreaterThan(cardRects[0].left);
  } else {
    expect(cardRects[1].top).toBeGreaterThan(cardRects[0].top);
  }
});
