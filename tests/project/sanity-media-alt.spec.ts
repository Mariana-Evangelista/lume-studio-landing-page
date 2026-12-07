import { expect, test } from "@playwright/test";
import manifest from "../../src/images/sanity-manifest.json" with { type: "json" };
import { mediaAltIssue } from "../../src/sanity/studio/schema/media-alt";

const SLOT_ID = "aboutClasses.smallGroup";

const baseline = manifest.slots[SLOT_ID];

function fieldWith(ref: string | undefined, alt: string) {
  return {
    ...(ref ? { image: { asset: { _ref: ref } } } : {}),
    alt,
  };
}

test.describe("media alt validation", () => {
  test("keeps an unchanged image valid", () => {
    expect(mediaAltIssue(fieldWith(baseline.assetRef, baseline.alt), SLOT_ID)).toBeUndefined();
  });

  test("requires a new alt when the image changes", () => {
    const issue = mediaAltIssue(fieldWith("image-new-asset-1200x900-webp", baseline.alt), SLOT_ID);

    expect(issue).toContain("Update the alt text");
  });

  test("accepts a changed image with a new alt", () => {
    expect(
      mediaAltIssue(
        fieldWith("image-new-asset-1200x900-webp", "A new class photo in the studio."),
        SLOT_ID,
      ),
    ).toBeUndefined();
  });

  test("ignores missing images", () => {
    expect(mediaAltIssue(fieldWith(undefined, baseline.alt), SLOT_ID)).toBeUndefined();
  });
});
