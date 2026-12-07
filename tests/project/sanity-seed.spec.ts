import { expect, test } from "@playwright/test";
import { buildSeedDocument } from "../../src/sanity/cli/seed";
import { applyPageOverrides } from "../../src/sanity/overrides";
import { siteContentDocument, siteContentValue } from "../../src/sanity/studio/seed-value";
import { indexPageCopy } from "../../src/static-data";

test.describe("sanity seed baseline", () => {
  test("maps the current copy without changing it", () => {
    expect(applyPageOverrides(indexPageCopy, siteContentValue())).toEqual(indexPageCopy);
  });

  test("builds the singleton siteContent document", () => {
    expect(siteContentDocument()).toMatchObject({
      _id: "siteContent",
      _type: "siteContent",
    });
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

  test("seeds media alt from the registry", () => {
    const value = siteContentValue();
    const sections = (value.pages as { index: { sections: Record<string, unknown> } }).index
      .sections;
    const hero = sections.hero as { poster: { alt: string }; still: { alt: string } };
    const classes = sections.aboutClasses as { smallGroup: { alt: string } };

    expect(hero.poster.alt).toBe("");
    expect(hero.still.alt).toBe("");
    expect(classes.smallGroup.alt).toBe(indexPageCopy.aboutClasses.mediaAlt[0]);
  });

  test("replaces stale top-level fields and keeps existing media", () => {
    const existing = {
      header: { eyebrow: "stale" },
      pages: {
        index: {
          sections: {
            hero: {
              poster: {
                image: { asset: { _ref: "image-abc123-1200x900-webp" } },
                alt: "Existing alt",
              },
            },
          },
        },
      },
    };

    const document = buildSeedDocument(existing);

    expect(document).not.toHaveProperty("header");
    const sections = (document.pages as { index: { sections: Record<string, unknown> } }).index
      .sections;
    expect(sections.hero).toMatchObject({
      poster: {
        image: { asset: { _ref: "image-abc123-1200x900-webp" } },
        alt: "Existing alt",
      },
    });
  });
});
