import { expect, test } from "@playwright/test";
import { SANITY_ALLOWLIST } from "../../src/sanity/allowlist";
import { SANITY_SECTION_QUERY, loadSanityPreviewContent } from "../../src/sanity/content";
import { SECTION_TYPES } from "../../src/sanity/sections";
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
    let requestedParams: Record<string, string | string[]> = {};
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
    expect(requestedQuery).toContain("_type in $sectionTypes");
    expect(requestedParams).toEqual({ sectionTypes: SECTION_TYPES });
  });

  test("reads the published perspective when the preview selects it", async () => {
    let requestedPerspective: string | undefined;

    await loadSanityPreviewContent(
      {
        withConfig: (config) => {
          requestedPerspective = config.perspective;

          return {
            fetch: () => Promise.resolve(null),
          };
        },
      },
      "published",
    );

    expect(requestedPerspective).toBe("published");
  });

  test("composes the section documents into page sections", async () => {
    const fixtureHeadline = "Fixture section headline";
    const content = await loadSanityPreviewContent({
      withConfig: () => ({
        fetch: () =>
          Promise.resolve([
            {
              _id: "index.hero",
              _type: "sectionIndexHero",
              headline: fixtureHeadline,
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

  test("ignores CTA labels and only accepts the destination", () => {
    const content = applySanityOverrides(indexPageCopy, {
      header: { cta: { label: "Fixture label", href: "#faq" } },
    });

    expect(content.header.cta.label).toBe(indexPageCopy.header.cta.label);
    expect(content.header.cta.href).toBe("#faq");
  });

  test("overrides class titles, instructor names and pricing plans", () => {
    const content = applySanityOverrides(indexPageCopy, {
      aboutClasses: {
        formats: [{ title: "Fixture class", description: "Fixture description" }],
      },
      aboutInstructors: {
        instructors: [{ name: "Fixture instructor" }],
      },
      pricing: {
        plans: [{ name: "Fixture plan", amount: "$999", period: "ONE DAY" }],
      },
    });

    expect(content.aboutClasses.formats[0]).toMatchObject({
      title: "Fixture class",
      description: "Fixture description",
    });
    expect(content.aboutInstructors.instructors[0].name).toBe("Fixture instructor");
    expect(content.aboutInstructors.instructors[0].role).toBe(
      indexPageCopy.aboutInstructors.instructors[0].role,
    );
    expect(content.pricing.plans[0]).toMatchObject({
      name: "Fixture plan",
      amount: "$999",
      period: "ONE DAY",
    });
    expect(content.pricing.plans[1].name).toBe(indexPageCopy.pricing.plans[1].name);
  });

  test("keeps navigation labels and links fixed", () => {
    const content = applySanityOverrides(indexPageCopy, {
      header: {
        items: [{ title: "Hijacked" }],
        links: [{ label: "Hijacked", href: "#hijacked" }],
      },
      footer: {
        items: [{ title: "Hijacked" }],
      },
    });

    expect(content.header.items).toEqual(indexPageCopy.header.items);
    expect(content.header.links).toEqual(indexPageCopy.header.links);
    expect(content.footer.items).toEqual(indexPageCopy.footer.items);
  });

  test("overrides contact values and CTA destinations without changing labels", () => {
    const fixtureAddress = "Fixture address";
    const fixturePhone = "(555) 501-0100";
    const content = applySanityOverrides(indexPageCopy, {
      visitDetails: {
        items: [{ body: fixtureAddress }],
        phone: { label: fixturePhone, href: "tel:+15550100" },
        cta: { href: "#pricing" },
      },
    });

    expect(content.visitDetails.items[0].body).toBe(fixtureAddress);
    expect(content.visitDetails.items[0].title).toBe(indexPageCopy.visitDetails.items[0].title);
    expect(content.visitDetails.contacts.phone.label).toBe(fixturePhone);
    expect(content.visitDetails.contacts.phone.href).toBe("tel:+15550100");
    expect(content.visitDetails.cta.label).toBe(indexPageCopy.visitDetails.cta.label);
    expect(content.visitDetails.cta.href).toBe("#pricing");
  });
});
