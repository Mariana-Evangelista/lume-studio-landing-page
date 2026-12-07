import { expect, test } from "@playwright/test";
import { isImageRef, previewImageRef } from "../../src/sanity/preview/media-ref";
import { publishedRevisionChanged } from "../../src/sanity/preview/published-revision";

const REQUESTED_REF = "image-13cc0a17f184c01c309e6bc1e4a2a34f58b19446-1280x853-jpg";
const DOCUMENT_REF = "image-74cae96be6ab0ee9e4d109d293fd46c72d969b72-1280x853-jpg";

function revisions(entries: Array<[string, string]>): Map<string, string> {
  return new Map(entries);
}

test.describe("preview media ref", () => {
  test("recognizes image references", () => {
    expect(isImageRef(REQUESTED_REF)).toBe(true);
    expect(isImageRef("not-a-ref")).toBe(false);
    expect(isImageRef("")).toBe(false);
    expect(isImageRef(null)).toBe(false);
  });

  test("prefers the requested ref", () => {
    expect(previewImageRef(REQUESTED_REF, DOCUMENT_REF)).toBe(REQUESTED_REF);
  });

  test("falls back to the document ref", () => {
    expect(previewImageRef("not-a-ref", DOCUMENT_REF)).toBe(DOCUMENT_REF);
    expect(previewImageRef(null, DOCUMENT_REF)).toBe(DOCUMENT_REF);
    expect(previewImageRef(null, undefined)).toBeUndefined();
  });
});

test.describe("published preview refresh", () => {
  test("ignores the first snapshot", () => {
    expect(publishedRevisionChanged(undefined, revisions([["index.hero", "rev-1"]]))).toBe(false);
  });

  test("detects a changed revision", () => {
    expect(
      publishedRevisionChanged(
        revisions([["index.hero", "rev-1"]]),
        revisions([["index.hero", "rev-2"]]),
      ),
    ).toBe(true);
  });

  test("detects added and removed documents", () => {
    expect(
      publishedRevisionChanged(
        revisions([["index.hero", "rev-1"]]),
        revisions([
          ["index.hero", "rev-1"],
          ["index.faq", "rev-1"],
        ]),
      ),
    ).toBe(true);
    expect(
      publishedRevisionChanged(
        revisions([
          ["index.hero", "rev-1"],
          ["index.faq", "rev-1"],
        ]),
        revisions([["index.hero", "rev-1"]]),
      ),
    ).toBe(true);
  });

  test("keeps an unchanged snapshot", () => {
    expect(
      publishedRevisionChanged(
        revisions([["index.hero", "rev-1"]]),
        revisions([["index.hero", "rev-1"]]),
      ),
    ).toBe(false);
  });
});
