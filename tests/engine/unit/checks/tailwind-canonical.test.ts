import { describe, expect, it } from "vitest";
import { collectClassStrings } from "../../../../src/engine/checks/class-strings";
import {
  resolveClassToken,
  splitClassTokens,
} from "../../../../src/engine/checks/tailwind-canonical";
import { parseThemeCss } from "../../../../src/engine/checks/tailwind-theme";

function suggest(token: string, css = ""): string | undefined {
  const result = resolveClassToken(token, parseThemeCss(css));
  return result.status === "canonical" ? result.suggestion : undefined;
}

function warn(token: string, css = ""): boolean {
  return resolveClassToken(token, parseThemeCss(css)).status === "warning";
}

describe("resolveClassToken", () => {
  it("maps container widths to the Tailwind v4 container scale", () => {
    expect(suggest("w-[32rem]")).toBe("w-lg");
    expect(suggest("max-w-[32rem]")).toBe("max-w-lg");
    expect(suggest("min-w-[32rem]")).toBe("min-w-lg");
    expect(suggest("w-[24rem]")).toBe("w-sm");
    expect(suggest("w-[28rem]")).toBe("w-md");
    expect(suggest("w-[36rem]")).toBe("w-xl");
    expect(suggest("w-[42rem]")).toBe("w-2xl");
  });

  it("maps spacing, text size and radius values", () => {
    expect(suggest("p-[2rem]")).toBe("p-8");
    expect(suggest("m-[0.5rem]")).toBe("m-2");
    expect(suggest("gap-[0.75rem]")).toBe("gap-3");
    expect(suggest("text-[0.875rem]")).toBe("text-sm");
    expect(suggest("text-[1rem]")).toBe("text-base");
    expect(suggest("rounded-[0.5rem]")).toBe("rounded-lg");
    expect(suggest("rounded-t-[0.5rem]")).toBe("rounded-t-lg");
  });

  it("keeps variants, importance and negative values", () => {
    expect(suggest("md:w-[32rem]")).toBe("md:w-lg");
    expect(suggest("hover:p-[2rem]")).toBe("hover:p-8");
    expect(suggest("dark:text-[1rem]")).toBe("dark:text-base");
    expect(suggest("md:hover:gap-[0.75rem]")).toBe("md:hover:gap-3");
    expect(suggest("md:[&>*]:p-[2rem]")).toBe("md:[&>*]:p-8");
    expect(suggest("-mt-[2rem]")).toBe("-mt-8");
    expect(suggest("mt-[-2rem]")).toBe("-mt-8");
    expect(suggest("w-[32rem]!")).toBe("w-lg!");
  });

  it("prefers custom @theme tokens over default scales", () => {
    const css = `@theme {
  --container-huge: 32rem;
  --radius-brand: 0.5rem;
  --text-brand: 0.875rem;
  --color-brand-primary: #2563eb;
}`;

    expect(suggest("w-[32rem]", css)).toBe("w-huge");
    expect(suggest("rounded-[0.5rem]", css)).toBe("rounded-brand");
    expect(suggest("text-[0.875rem]", css)).toBe("text-brand");
    expect(suggest("bg-[#2563eb]", css)).toBe("bg-brand-primary");
  });

  it("does not use a default token that @theme overrides", () => {
    const css = "@theme {\n  --container-lg: 30rem;\n}\n";

    expect(suggest("w-[32rem]", css)).toBeUndefined();
    expect(warn("w-[32rem]", css)).toBe(true);
  });

  it("warns for numeric arbitrary values without a canonical utility", () => {
    expect(warn("w-[33.5rem]")).toBe(true);
    expect(warn("text-[1.05rem]")).toBe(true);
    expect(warn("rounded-[0.55rem]")).toBe(true);
  });

  it("ignores values that are not canonicalizable lengths", () => {
    for (const token of [
      "w-[50%]",
      "w-[var(--hero-width)]",
      "w-[calc(100%-2rem)]",
      "bg-[url('/hero.png')]",
      "[mask-type:luminance]",
      "p-8",
      "text-white",
    ]) {
      expect(suggest(token)).toBeUndefined();
      expect(warn(token)).toBe(false);
    }
  });

  it("does not treat colors, arbitrary properties or plain utilities as failures", () => {
    expect(suggest("bg-[#0f172a]")).toBeUndefined();
    expect(warn("bg-[#0f172a]")).toBe(false);
    expect(warn("p-8")).toBe(false);
  });
});

describe("splitClassTokens", () => {
  it("returns tokens with offsets inside the class value", () => {
    expect(splitClassTokens("p-[2rem]  md:w-[32rem]\n")).toEqual([
      { token: "p-[2rem]", offset: 0 },
      { token: "md:w-[32rem]", offset: 10 },
    ]);
  });
});

describe("collectClassStrings", () => {
  it("collects Astro class attributes, class:list and frontmatter helpers", () => {
    const content = `---
const styles = cn("p-[2rem]", active && "m-[0.5rem]");
const url = "https://example.com/w-[32rem]";
---
<section class="w-[32rem] hover:p-[2rem]" class:list={["gap-[0.75rem]"]}></section>
`;
    const values = collectClassStrings(content, "Hero.astro", ".astro").map((entry) => entry.value);

    expect(values).toContain("w-[32rem] hover:p-[2rem]");
    expect(values).toContain("gap-[0.75rem]");
    expect(values).toContain("p-[2rem]");
    expect(values).toContain("m-[0.5rem]");
    expect(values.join(" ")).not.toContain("https://example.com/w-[32rem]");
  });

  it("collects TSX className, cn and clsx class strings", () => {
    const content = `const base = cn("p-[2rem]");
const variant = clsx({ "m-[0.5rem]": active });
export const Button = () => <button className="w-[32rem]" />;
`;
    const values = collectClassStrings(content, "Button.tsx", ".tsx").map((entry) => entry.value);

    expect(values).toEqual(expect.arrayContaining(["w-[32rem]", "p-[2rem]", "m-[0.5rem]"]));
  });
});
