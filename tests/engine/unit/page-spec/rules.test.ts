import { describe, expect, it } from "vitest";
import {
  parseRulesList,
  parseRulesNotFound,
  parseRulesSections,
} from "../../../../scripts/page-spec/rules";

const RULES = [
  "# Site",
  "",
  "## Sections",
  "",
  "| id | type | order | copyKey |",
  "| --- | --- | --- | --- |",
  "| header | header | 0 | header |",
  "| hero | hero | 1 | hero |",
  "",
  "### about",
  "",
  "| id | type | order | copyKey |",
  "| --- | --- | --- | --- |",
  "| team | team | 2 | teamCopy |",
  "",
  "## 404",
  "",
  '- en: title "Lost", description "No page", backHome "Home"',
  '- pt-br: title "Perdido"',
  "",
  "## SEO",
  "",
  "- title: Site",
].join("\n");

describe("parseRulesSections", () => {
  it("parses global sections and page-scoped sections", () => {
    expect(parseRulesSections(RULES)).toEqual({
      global: [
        { id: "header", type: "header", order: 0, copyKey: "header", pageId: undefined },
        { id: "hero", type: "hero", order: 1, copyKey: "hero", pageId: undefined },
      ],
      byPage: {
        about: [{ id: "team", type: "team", order: 2, copyKey: "teamCopy", pageId: "about" }],
      },
    });
  });

  it("returns empty sections when the table is absent", () => {
    expect(parseRulesSections("# Site\n")).toEqual({ global: [], byPage: {} });
  });
});

describe("parseRulesNotFound", () => {
  it("parses localized 404 copy", () => {
    expect(parseRulesNotFound(RULES)).toEqual({
      en: { title: "Lost", description: "No page", backHome: "Home" },
      "pt-br": { title: "Perdido" },
    });
  });

  it("returns undefined without a 404 block", () => {
    expect(parseRulesNotFound("# Site\n")).toBeUndefined();
  });
});

describe("parseRulesList", () => {
  it("parses bullet rules and preserves their order", () => {
    expect(
      parseRulesList(["## Rules", "", "- First rule.", "- Second rule.", "", "## SEO"].join("\n")),
    ).toEqual({ present: true, rules: ["First rule.", "Second rule."] });
  });

  it("parses a rule table and ignores the separator", () => {
    expect(
      parseRulesList(
        ["## Rules", "", "| rule |", "| --- |", "| Keep the layout stable. |"].join("\n"),
      ),
    ).toEqual({ present: true, rules: ["Keep the layout stable."] });
  });

  it("uses paragraphs when the section has no list or table", () => {
    expect(parseRulesList(["## Rules", "", "No fake contact links."].join("\n"))).toEqual({
      present: true,
      rules: ["No fake contact links."],
    });
  });

  it("distinguishes an absent section from an empty one", () => {
    expect(parseRulesList("## SEO\n")).toEqual({ present: false, rules: [] });
    expect(parseRulesList("## Rules\n\n## SEO\n")).toEqual({ present: true, rules: [] });
  });
});
