import { expect, test } from "@playwright/test";
import { buildSectionSeedDocuments } from "../../src/sanity/cli/seed";
import { applyPageOverrides } from "../../src/sanity/overrides";
import { composeSectionContentDocument } from "../../src/sanity/sections";
import { sectionContentDocuments, siteContentValue } from "../../src/sanity/studio/seed-value";
import { indexPageCopy } from "../../src/static-data";

test.describe("sanity seed baseline", () => {
  test("maps the current copy without changing it", () => {
    const document = composeSectionContentDocument(sectionContentDocuments());

    expect(applyPageOverrides(indexPageCopy, document)).toEqual(indexPageCopy);
  });

  test("builds one sectionContent document per section", () => {
    const documents = sectionContentDocuments();

    expect(documents.length).toBeGreaterThan(1);
    expect(documents.every((document) => document._type === "sectionContent")).toBe(true);
    expect(documents.every((document) => document._id === `index.${document.sectionId}`)).toBe(
      true,
    );
    expect(documents.some((document) => document._id === "siteContent")).toBe(false);
  });

  test("keeps every object array item keyed", () => {
    const value = siteContentValue();
    const sections = (value.pages as { index: { sections: Record<string, unknown> } }).index
      .sections;
    const header = sections.header as { items: Array<{ _key: string }> };
    const faq = sections.faq as { faq: Array<{ _key: string }> };

    expect(header.items.every((item) => item._key.length > 0)).toBe(true);
    expect(faq.faq.every((item) => item._key.length > 0)).toBe(true);
  });

  test("seeds editable media alt from the registry", () => {
    const documents = sectionContentDocuments();
    const classes = documents.find((document) => document.sectionId === "aboutClasses");
    const hero = documents.find((document) => document.sectionId === "hero");
    const sections = classes?.content as Record<string, { smallGroup: { alt: string } }>;
    const heroSections = hero?.content as Record<string, Record<string, unknown>> | undefined;

    expect(sections.aboutClasses.smallGroup.alt).toBe(indexPageCopy.aboutClasses.mediaAlt[0]);
    expect(heroSections?.hero).not.toHaveProperty("poster");
    expect(heroSections?.hero).not.toHaveProperty("still");
  });

  test("keeps existing media on the matching section document", () => {
    const existing = {
      _id: "index.aboutClasses",
      _type: "sectionContent",
      pageId: "index",
      sectionId: "aboutClasses",
      content: {
        aboutClasses: {
          smallGroup: {
            image: { asset: { _ref: "image-abc123-1200x900-webp" } },
            alt: "Existing alt",
          },
          headline: "Stale headline",
        },
      },
    };

    const document = buildSectionSeedDocuments([existing]).find(
      (entry) => entry._id === "index.aboutClasses",
    );

    expect(document?.content).toMatchObject({
      aboutClasses: {
        headline: indexPageCopy.aboutClasses.headline,
        smallGroup: {
          image: { asset: { _ref: "image-abc123-1200x900-webp" } },
          alt: "Existing alt",
        },
      },
    });
  });
});
