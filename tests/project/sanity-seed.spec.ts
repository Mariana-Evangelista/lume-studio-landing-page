import { expect, test } from "@playwright/test";
import { applySanityOverrides } from "../../src/sanity/overrides";
import { siteContentDocument, siteContentValue } from "../../src/sanity/studio/seed-value";
import { indexPageCopy } from "../../src/static-data";

test.describe("sanity seed baseline", () => {
  test("maps the current copy without changing it", () => {
    expect(applySanityOverrides(indexPageCopy, siteContentValue())).toEqual(indexPageCopy);
  });

  test("builds the singleton siteContent document", () => {
    expect(siteContentDocument()).toMatchObject({
      _id: "siteContent",
      _type: "siteContent",
    });
  });

  test("keys every object array item", () => {
    const value = siteContentValue();
    const header = value.header as { items: Array<{ _key: string }> };
    const faq = value.faq as { faq: Array<{ _key: string }> };

    expect(header.items.every((item) => item._key.length > 0)).toBe(true);
    expect(faq.faq.every((item) => item._key.length > 0)).toBe(true);
  });
});
