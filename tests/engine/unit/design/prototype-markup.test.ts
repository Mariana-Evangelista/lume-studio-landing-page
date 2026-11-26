import { describe, expect, it } from "vitest";
import {
  collectSectionIds,
  validatePrototypeMarkup,
} from "../../../../scripts/design/prototype-markup";

const EXPECTED = ["header", "hero", "footer"];

describe("collectSectionIds", () => {
  it("reads single and double quoted attributes once", () => {
    const html = `
      <header data-section="header"></header>
      <section data-section='hero'></section>
      <section data-section="hero"></section>
      <footer data-section=footer></footer>
    `;

    expect(collectSectionIds(html)).toEqual(["header", "hero", "footer"]);
  });
});

describe("validatePrototypeMarkup", () => {
  it("reports missing markup when no section root is annotated", () => {
    const errors = validatePrototypeMarkup("<main><h1>Prototype</h1></main>", EXPECTED, "index.html");

    expect(errors).toHaveLength(1);
    expect(errors[0]?.code).toBe("section_markup_missing");
    expect(errors[0]?.path).toBe("index.html");
    expect(errors[0]?.message).toContain("header, hero, footer");
    expect(errors[0]?.message).toContain("docs/prototype-contract.md");
  });

  it("lists the section ids that are missing", () => {
    const html = '<header data-section="header"></header><section data-section="hero"></section>';
    const errors = validatePrototypeMarkup(html, EXPECTED, "index.html");

    expect(errors).toHaveLength(1);
    expect(errors[0]?.code).toBe("section_markup_incomplete");
    expect(errors[0]?.message).toContain("missing [data-section] for: footer");
  });

  it("accepts markup that covers every expected section", () => {
    const html = [
      '<header data-section="header"></header>',
      '<section data-section="hero"></section>',
      '<footer data-section="footer"></footer>',
    ].join("");

    expect(validatePrototypeMarkup(html, EXPECTED, "index.html")).toEqual([]);
  });

  it("accepts prototype-only sections when the spec lists none", () => {
    const html = '<header data-section="header"></header>';

    expect(validatePrototypeMarkup(html, [], "index.html")).toEqual([]);
  });
});
