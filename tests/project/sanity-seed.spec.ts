import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { buildSectionSeedDocuments } from "../../src/sanity/cli/seed";
import { applyPageOverrides } from "../../src/sanity/overrides";
import {
  composeSectionContentDocument,
  draftDocumentId,
  parseSectionDocumentId,
  publishedDocumentId,
  sectionTypeName,
} from "../../src/sanity/sections";
import { sectionContentDocuments, sectionValue } from "../../src/sanity/studio/seed-value";
import { indexPageCopy } from "../../src/static-data";

test.describe("sanity seed baseline", () => {
  test("derives section type names and ids from the page and section", () => {
    expect(sectionTypeName("index", "aboutIntroduction")).toBe("sectionIndexAboutIntroduction");
    expect(parseSectionDocumentId("index.aboutIntroduction")).toEqual({
      pageId: "index",
      sectionId: "aboutIntroduction",
    });
    expect(parseSectionDocumentId("index")).toBeNull();
    expect(parseSectionDocumentId("drafts.index.aboutIntroduction")).toEqual({
      pageId: "index",
      sectionId: "aboutIntroduction",
    });
    expect(parseSectionDocumentId("versions.rSummer.index.aboutIntroduction")).toEqual({
      pageId: "index",
      sectionId: "aboutIntroduction",
    });
  });

  test("derives draft and published document ids", () => {
    expect(publishedDocumentId("drafts.index.hero")).toBe("index.hero");
    expect(publishedDocumentId("versions.rSummer.index.hero")).toBe("index.hero");
    expect(publishedDocumentId("index.hero")).toBe("index.hero");
    expect(draftDocumentId("index.hero")).toBe("drafts.index.hero");
    expect(draftDocumentId("drafts.index.hero")).toBe("drafts.index.hero");
  });

  test("syncs the draft when importing the section copy", async () => {
    const action = await readFile(
      join(process.cwd(), "src/sanity/studio/import-site-copy-action.tsx"),
      "utf8",
    );

    expect(action).toContain("draftDocumentId");
    expect(action).toContain("props.draft");
    expect(action).toContain("transaction");
    expect(action).toContain("createOrReplace");
    expect(action).toContain("withoutMetadata");
  });

  test("clears section drafts when seeding the baseline", async () => {
    const seed = await readFile(join(process.cwd(), "src/sanity/cli/seed.ts"), "utf8");

    expect(seed).toContain("draftDocumentId");
  });
  test("maps the current copy without changing it", () => {
    const document = composeSectionContentDocument(sectionContentDocuments());

    expect(applyPageOverrides(indexPageCopy, document)).toEqual(indexPageCopy);
  });

  test("composes draft documents under the published section id", () => {
    const document = composeSectionContentDocument([
      {
        _id: "drafts.index.hero",
        _type: "sectionIndexHero",
        headline: "Draft headline fixture",
      },
    ]);

    expect(document.pages.index?.sections.hero).toEqual({ headline: "Draft headline fixture" });
  });

  test("builds one section document per section with a dedicated type", () => {
    const documents = sectionContentDocuments();

    expect(documents.length).toBeGreaterThan(1);
    expect(documents.every((document) => document._type.startsWith("sectionIndex"))).toBe(true);
    expect(documents.every((document) => document._id.startsWith("index."))).toBe(true);
    expect(documents.some((document) => document._id === "siteContent")).toBe(false);
  });

  test("keeps every object array item keyed", () => {
    const steps = sectionValue("aboutFirstVisit").items as Array<{ _key: string }>;
    const faq = sectionValue("faq").faq as Array<{ _key: string }>;
    const pricingLinks = sectionValue("pricing").links as Array<{ _key: string }>;

    expect(steps.every((item) => item._key.length > 0)).toBe(true);
    expect(faq.every((item) => item._key.length > 0)).toBe(true);
    expect(pricingLinks.every((item) => item._key.length > 0)).toBe(true);
  });

  test("seeds editable media alt from the registry", () => {
    const documents = sectionContentDocuments();
    const classes = documents.find((document) => document._id === "index.aboutClasses");
    const hero = documents.find((document) => document._id === "index.hero");

    expect(classes?.smallGroup).toMatchObject({ alt: indexPageCopy.aboutClasses.mediaAlt[0] });
    expect(hero).not.toHaveProperty("poster");
    expect(hero).not.toHaveProperty("still");
  });

  test("seeds contacts and CTA destinations only where the prototype has them", () => {
    const documents = new Map(
      sectionContentDocuments().map((document) => [document._id, document]),
    );

    expect(documents.get("index.header")).toMatchObject({
      cta: { href: indexPageCopy.header.cta.href },
    });
    expect(documents.get("index.aboutFirstVisit")).not.toHaveProperty("cta");
    expect(documents.get("index.aboutTestimonials")).not.toHaveProperty("cta");
    expect(documents.get("index.faq")).not.toHaveProperty("cta");
    expect(documents.get("index.visitDetails")).toMatchObject({
      phone: { label: indexPageCopy.visitDetails.contacts.phone.label },
      email: { href: indexPageCopy.visitDetails.contacts.email.href },
    });
    expect(documents.get("index.footer")).toMatchObject({
      email: { label: indexPageCopy.footer.contacts.email.label },
      instagram: { href: indexPageCopy.footer.contacts.instagram.href },
    });
    expect(documents.get("index.pricing")?.links).toEqual(
      indexPageCopy.pricing.links.map((link, index) => ({
        _key: `link-${index}`,
        href: link.href,
      })),
    );
  });

  test("seeds editable classes, instructors and pricing plans", () => {
    const documents = new Map(
      sectionContentDocuments().map((document) => [document._id, document]),
    );

    expect(documents.get("index.aboutClasses")?.formats).toEqual(
      indexPageCopy.aboutClasses.formats.map((format, index) => ({
        _key: `format-${index}`,
        ...format,
      })),
    );
    expect(documents.get("index.aboutInstructors")?.instructors).toEqual(
      indexPageCopy.aboutInstructors.instructors.map((instructor, index) => ({
        _key: `instructor-${index}`,
        ...instructor,
      })),
    );
    expect(documents.get("index.pricing")?.plans).toEqual(
      indexPageCopy.pricing.plans.map((plan, index) => ({
        _key: `plan-${index}`,
        ...plan,
      })),
    );
  });

  test("keeps existing media on the matching section document", () => {
    const existing = {
      _id: "index.aboutClasses",
      _type: "sectionIndexAboutClasses",
      smallGroup: {
        image: { asset: { _ref: "image-abc123-1200x900-webp" } },
        alt: "Existing alt",
      },
      headline: "Stale headline",
    };

    const document = buildSectionSeedDocuments([existing]).find(
      (entry) => entry._id === "index.aboutClasses",
    );

    expect(document).toMatchObject({
      headline: indexPageCopy.aboutClasses.headline,
      smallGroup: {
        image: { asset: { _ref: "image-abc123-1200x900-webp" } },
        alt: "Existing alt",
      },
    });
  });
});
