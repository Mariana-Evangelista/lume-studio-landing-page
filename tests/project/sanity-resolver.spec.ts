import { expect, test } from "@playwright/test";
import { SANITY_ALLOWLIST } from "../../src/sanity/allowlist";
import { applySanityOverrides } from "../../src/sanity/overrides";
import { resolveSiteContent } from "../../src/sanity/resolver";
import { indexPageCopy } from "../../src/static-data";

test.describe("sanity resolver", () => {
  test("keeps static copy when the document is missing", async () => {
    const content = await resolveSiteContent({ preview: false }, async () => null);

    expect(content).toEqual(indexPageCopy);
  });

  test("keeps static copy when the request fails", async () => {
    const content = await resolveSiteContent({ preview: false }, async () => {
      throw new Error("fixture failure");
    });

    expect(content).toEqual(indexPageCopy);
  });

  test("resolves published content when preview is disabled", async () => {
    const seen: boolean[] = [];
    const content = await resolveSiteContent({ preview: false }, async (preview) => {
      seen.push(preview);
      return {};
    });

    expect(seen).toEqual([false]);
    expect(content).toEqual(indexPageCopy);
  });

  test("resolves drafts when preview is enabled", async () => {
    const seen: boolean[] = [];
    const draftHeadline = "Fixture draft headline";
    const content = await resolveSiteContent({ preview: true }, async (preview) => {
      seen.push(preview);
      return preview ? { hero: { headline: draftHeadline } } : {};
    });

    expect(seen).toEqual([true]);
    expect(content.hero.headline).toBe(draftHeadline);
  });

  test("applies allowlisted text and ignores unknown fields", () => {
    const fixtureHeadline = "Fixture hero headline";
    const content = applySanityOverrides(indexPageCopy, {
      hero: { headline: fixtureHeadline, unknownField: "Fixture ignored" },
      unknownSection: { headline: "Fixture ignored" },
    });

    expect(content.hero.headline).toBe(fixtureHeadline);
    expect(content.hero).not.toHaveProperty("unknownField");
    expect(content).not.toHaveProperty("unknownSection");
  });

  test("falls back when a value is empty, wrong or too long", () => {
    const overlongHeadline = "x".repeat(SANITY_ALLOWLIST.hero.headline + 1);
    const content = applySanityOverrides(indexPageCopy, {
      hero: { eyebrow: "", headline: overlongHeadline },
      aboutIntroduction: { body: 42 },
      faq: { headline: null },
    });

    expect(content.hero.eyebrow).toBe(indexPageCopy.hero.eyebrow);
    expect(content.hero.headline).toBe(indexPageCopy.hero.headline);
    expect(content.aboutIntroduction.body).toBe(indexPageCopy.aboutIntroduction.body);
    expect(content.faq.headline).toBe(indexPageCopy.faq.headline);
  });

  test("overrides list items by index and keeps the static structure", () => {
    const fixtureQuestion = "Fixture question";
    const fixtureAnswer = "Fixture answer";
    const content = applySanityOverrides(indexPageCopy, {
      faq: {
        faq: [
          { question: fixtureQuestion, answer: "" },
          { question: 42 },
          { answer: fixtureAnswer },
        ],
      },
    });

    expect(content.faq.faq).toHaveLength(indexPageCopy.faq.faq.length);
    expect(content.faq.faq[0].question).toBe(fixtureQuestion);
    expect(content.faq.faq[0].answer).toBe(indexPageCopy.faq.faq[0].answer);
    expect(content.faq.faq[1].question).toBe(indexPageCopy.faq.faq[1].question);
    expect(content.faq.faq[2].answer).toBe(fixtureAnswer);
    expect(content.faq.faq[2].question).toBe(indexPageCopy.faq.faq[2].question);
  });

  test("overrides contact text without changing links", () => {
    const fixtureAddress = "Fixture address";
    const fixturePhone = "Fixture phone";
    const content = applySanityOverrides(indexPageCopy, {
      visitDetails: {
        items: [{ body: fixtureAddress }],
        links: [{ label: fixturePhone, href: indexPageCopy.visitDetails.cta.href }],
      },
    });

    expect(content.visitDetails.items[0].body).toBe(fixtureAddress);
    expect(content.visitDetails.items[0].title).toBe(indexPageCopy.visitDetails.items[0].title);
    expect(content.visitDetails.links[0].label).toBe(fixturePhone);
    expect(content.visitDetails.links[0].href).toBe(indexPageCopy.visitDetails.links[0].href);
  });
});
