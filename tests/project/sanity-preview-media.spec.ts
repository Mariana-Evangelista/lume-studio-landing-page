import { expect, test } from "@playwright/test";
import { draftRemoved } from "../../src/sanity/preview/draft-revisions";
import { isImageRef, previewImageRef } from "../../src/sanity/preview/media-ref";
import { previewMediaSrc } from "../../src/sanity/preview/media-src";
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

  test("keeps the requested ref while the client revision matches the document", () => {
    expect(previewImageRef(REQUESTED_REF, "rev-1", DOCUMENT_REF, "rev-1")).toBe(REQUESTED_REF);
  });

  test("falls back to the document when the client revision is stale", () => {
    expect(previewImageRef(REQUESTED_REF, "rev-1", DOCUMENT_REF, "rev-2")).toBe(DOCUMENT_REF);
    expect(previewImageRef(REQUESTED_REF, null, DOCUMENT_REF, "rev-2")).toBe(DOCUMENT_REF);
  });

  test("falls back to the requested ref when the document is unavailable", () => {
    expect(previewImageRef(REQUESTED_REF, "rev-1", undefined, undefined)).toBe(REQUESTED_REF);
    expect(previewImageRef("not-a-ref", "rev-1", undefined, undefined)).toBeUndefined();
  });
});

test.describe("preview media URL", () => {
  test("carries the document revision", () => {
    expect(previewMediaSrc("aboutClasses.smallGroup", REQUESTED_REF, "rev-1")).toBe(
      `/preview/media/aboutClasses.smallGroup?v=${encodeURIComponent(REQUESTED_REF)}&r=rev-1`,
    );
  });

  test("omits the revision when it is unavailable", () => {
    expect(previewMediaSrc("aboutClasses.smallGroup", REQUESTED_REF)).toBe(
      `/preview/media/aboutClasses.smallGroup?v=${encodeURIComponent(REQUESTED_REF)}`,
    );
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

test.describe("preview draft watch", () => {
  test("ignores the first snapshot", () => {
    expect(draftRemoved(null, new Set(["drafts.index.hero"]))).toBe(false);
  });

  test("keeps watching when drafts are added", () => {
    expect(
      draftRemoved(
        new Set(["drafts.index.hero"]),
        new Set(["drafts.index.hero", "drafts.index.faq"]),
      ),
    ).toBe(false);
  });

  test("reloads when a draft disappears", () => {
    expect(draftRemoved(new Set(["drafts.index.hero"]), new Set())).toBe(true);
    expect(
      draftRemoved(
        new Set(["drafts.index.hero", "drafts.index.faq"]),
        new Set(["drafts.index.hero"]),
      ),
    ).toBe(true);
  });
});
