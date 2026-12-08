import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  isAmount,
  isEmailLabel,
  isInstagramLabel,
  isPeriod,
  isPhoneLabel,
  isValidContactLabel,
} from "../../src/sanity/formats";
import { applySanityOverrides } from "../../src/sanity/overrides";
import { indexPageCopy } from "../../src/static-data";

const BASE = indexPageCopy;

test.describe("field formats", () => {
  test("accepts a phone label", () => {
    expect(isPhoneLabel("(512) 555-0147")).toBe(true);
    expect(isPhoneLabel("+1 512 555 0147")).toBe(true);
    expect(isPhoneLabel("555")).toBe(false);
    expect(isPhoneLabel("call me")).toBe(false);
  });

  test("accepts an email label", () => {
    expect(isEmailLabel("hello@lumestudio.example")).toBe(true);
    expect(isEmailLabel("hello")).toBe(false);
    expect(isEmailLabel("a@b")).toBe(false);
  });

  test("accepts an Instagram label", () => {
    expect(isInstagramLabel("@lumestudio.atx")).toBe(true);
    expect(isInstagramLabel("lumestudio.atx")).toBe(true);
    expect(isInstagramLabel("with space")).toBe(false);
  });

  test("accepts a pricing amount and period", () => {
    expect(isAmount("$0")).toBe(true);
    expect(isAmount("$189")).toBe(true);
    expect(isAmount("$1,234")).toBe(true);
    expect(isAmount("189")).toBe(false);
    expect(isAmount("free")).toBe(false);
    expect(isPeriod("ONE VISIT")).toBe(true);
    expect(isPeriod("PER MONTH")).toBe(true);
    expect(isPeriod("per month")).toBe(false);
    expect(isPeriod("")).toBe(false);
  });
});

test.describe("baseline copy", () => {
  test("passes every field format", () => {
    expect(isValidContactLabel("phone", BASE.visitDetails.contacts.phone.label)).toBe(true);
    expect(isValidContactLabel("email", BASE.visitDetails.contacts.email.label)).toBe(true);
    expect(isValidContactLabel("email", BASE.footer.contacts.email.label)).toBe(true);
    expect(isValidContactLabel("instagram", BASE.footer.contacts.instagram.label)).toBe(true);

    for (const plan of BASE.pricing.plans) {
      expect(isAmount(plan.amount)).toBe(true);
      expect(isPeriod(plan.period)).toBe(true);
    }
  });

  test("keeps the fixed array counts", () => {
    expect(BASE.aboutClasses.formats).toHaveLength(3);
    expect(BASE.aboutFirstVisit.items).toHaveLength(4);
    expect(BASE.aboutInstructors.instructors).toHaveLength(2);
    expect(BASE.aboutTestimonials.testimonials).toHaveLength(3);
    expect(BASE.pricing.plans).toHaveLength(4);
    expect(BASE.pricing.links).toHaveLength(4);
    expect(BASE.pricing.paragraphs).toHaveLength(7);
    expect(BASE.faq.faq).toHaveLength(5);
    expect(BASE.faq.paragraphs).toHaveLength(5);
    expect(BASE.visitDetails.items).toHaveLength(3);
    expect(BASE.footer.paragraphs).toHaveLength(3);
  });
});

test.describe("runtime fallbacks", () => {
  test("falls back to the baseline for an invalid contact label", () => {
    const result = applySanityOverrides(BASE, {
      visitDetails: { phone: { label: "call me", href: "tel:+15125550147" } },
    });

    expect(result.visitDetails.contacts.phone.label).toBe(BASE.visitDetails.contacts.phone.label);
  });

  test("falls back to the baseline for an invalid amount and period", () => {
    const result = applySanityOverrides(BASE, {
      pricing: {
        plans: [
          {
            name: BASE.pricing.plans[0].name,
            description: BASE.pricing.plans[0].description,
            detail: BASE.pricing.plans[0].detail,
            amount: "189",
            period: "per month",
          },
        ],
      },
    });

    expect(result.pricing.plans[0].amount).toBe(BASE.pricing.plans[0].amount);
    expect(result.pricing.plans[0].period).toBe(BASE.pricing.plans[0].period);
  });
});

test.describe("studio schema wiring", () => {
  test("uses the shared format validators and the baseline counts", async () => {
    const fields = await readFile(
      join(process.cwd(), "src/sanity/studio/schema/fields.ts"),
      "utf8",
    );
    const sectionFields = await readFile(
      join(process.cwd(), "src/sanity/studio/schema/section-fields.ts"),
      "utf8",
    );

    expect(fields).toContain("isValidContactLabel");
    expect(fields).toContain("isAmount");
    expect(fields).toContain("isPeriod");
    expect(fields).toContain("rule.required()");
    expect(sectionFields).toContain("indexPageCopy");
  });
});
