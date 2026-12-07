import { expect, test } from "@playwright/test";
import { buildPreviewDataAttributes } from "../../src/sanity/preview/build-data-attributes";
import { mediaRegistry } from "../../src/images/registry";

test.describe("preview data attributes", () => {
  test("annotates every CTA destination with its section document", () => {
    const attributes = buildPreviewDataAttributes();

    expect(attributes.sections.header?.cta).toContain("id=index.header");
    expect(attributes.sections.header?.cta).toContain("type=sectionIndexHeader");
    expect(attributes.sections.header?.cta).toContain("path=cta.href");
    expect(attributes.sections.hero?.cta).toContain("path=cta.href");
    expect(attributes.sections.visitDetails?.cta).toContain("type=sectionIndexVisitDetails");
    expect(attributes.sections.footer?.cta).toContain("type=sectionIndexFooter");
  });

  test("annotates every pricing plan destination", () => {
    const attributes = buildPreviewDataAttributes();

    expect(attributes.sections.pricing?.links).toHaveLength(4);
    attributes.sections.pricing?.links?.forEach((link, index) => {
      expect(link).toContain(`path=links:${index}.href`);
    });
  });

  test("annotates every editable image slot", () => {
    const attributes = buildPreviewDataAttributes();

    for (const slot of mediaRegistry) {
      expect(attributes.media[slot.id]).toContain(`id=${slot.pageId}.${slot.sectionId}`);
      expect(attributes.media[slot.id]).toContain(`path=${slot.fieldName}.image`);
    }
  });
});
