import { expect, test } from "@playwright/test";
import { SANITY_ALLOWLIST } from "../../src/sanity/allowlist";
import { SANITY_SECTION_QUERY, loadSanityPreviewContent } from "../../src/sanity/content";
import { applySanityOverrides } from "../../src/sanity/overrides";
import { resolvePreviewSiteContent } from "../../src/sanity/resolver";
import { indexPageCopy } from "../../src/static-data";

test.describe("sanity preview resolver", () => {
  test("keeps static copy when the document is missing", async () => {
    const content = await resolvePreviewSiteContent(async () => null);

    expect(content).toEqual(indexPageCopy);
  });

  test("keeps static copy when the request fails", async () => {
    const content = await resolvePreviewSiteContent(async () => {
      throw new Error("fixture failure");
    });

    expect(content).toEqual(indexPageCopy);
  });

  test("resolves drafts through the preview loader", async () => {
    const draftHeadline = "Fixture draft headline";
    const content = await resolvePreviewSiteContent(async () => ({
      pages: { index: { sections: { hero: { headline: draftHeadline } } } },
    }));

    expect(content.hero.headline).toBe(draftHeadline);
  });

  test("reads the sectionContent documents in the preview perspective", async () => {
    let requestedPerspective: string | undefined;
    let requestedQuery = "";
    let requestedParams: Record<string, string> = {};
    let stegaEnabled = false;

    await loadSanityPreviewContent({
      withConfig: (config) => {
        requestedPerspective = config.perspective;
        stegaEnabled = config.stega?.enabled === true;

        return {
          fetch: (query, params) => {
            requestedQuery = query;
            requestedParams = params;
            return Promise.resolve(null);
          },
        };
      },
    });

    expect(requestedPerspective).toBe("drafts");
    expect(stegaEnabled).toBe(true);
    expect(requestedQuery).toBe(SANITY_SECTION_QUERY);
    expect(requestedQuery).toContain("_type == $sectionType");
    expect(requestedParams).toEqual({ sectionType: "sectionContent" });
  });

  test("composes the section documents into page sections", async () => {
    const fixtureHeadline = "Fixture section headline";
    const content = await loadSanityPreviewContent({
      withConfig: () => ({
        fetch: () =>
          Promise.resolve([
            {
              pageId: "index",
              sectionId: "hero",
              content: { hero: { headline: fixtureHeadline } },
            },
          ]),
      }),
    });

    expect(content).toEqual({
      pages: { index: { sections: { hero: { headline: fixtureHeadline } } } },
    });
  });

  test("validates stega-encoded copy by its visible length and keeps the suffix", () => {
    const encoded = `${indexPageCopy.hero.headline}\u200b\u200b\u200b\u200b\u200c\u200d\u2060\u200b`;
    const content = applySanityOverrides(indexPageCopy, { hero: { headline: encoded } });

    expect(content.hero.headline).toBe(encoded);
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

  test("overrides the pricing trial note", () => {
    const fixtureTrialNote = "Fixture trial note";
    const content = applySanityOverrides(indexPageCopy, {
      pricing: { trialNote: fixtureTrialNote },
    });

    expect(content.pricing.trialNote).toBe(fixtureTrialNote);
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
