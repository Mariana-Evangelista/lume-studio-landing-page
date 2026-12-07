import { expect, test } from "@playwright/test";
import manifest from "../../src/images/sanity-manifest.json" with { type: "json" };
import { mediaAltIssues } from "../../src/sanity/studio/schema/media-alt";

const SECTION_ID = "aboutClasses";
const FIELD_NAME = "smallGroup";
const SLOT_ID = "aboutClasses.smallGroup";

const baseline = manifest.slots[SLOT_ID];

function documentWith(ref: string | undefined, alt: string): Record<string, unknown> {
  return {
    [FIELD_NAME]: {
      ...(ref ? { image: { asset: { _ref: ref } } } : {}),
      alt,
    },
  };
}

test.describe("media alt validation", () => {
  test("keeps an unchanged image valid", () => {
    expect(mediaAltIssues(documentWith(baseline.assetRef, baseline.alt), SECTION_ID)).toEqual([]);
  });

  test("requires a new alt when the image changes", () => {
    const issues = mediaAltIssues(
      documentWith("image-new-asset-1200x900-webp", baseline.alt),
      SECTION_ID,
    );

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("Update the alt text");
  });

  test("accepts a changed image with a new alt", () => {
    expect(
      mediaAltIssues(
        documentWith("image-new-asset-1200x900-webp", "A new class photo in the studio."),
        SECTION_ID,
      ),
    ).toEqual([]);
  });

  test("ignores missing images", () => {
    expect(mediaAltIssues(documentWith(undefined, baseline.alt), SECTION_ID)).toEqual([]);
  });
});
