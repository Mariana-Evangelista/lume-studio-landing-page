import { expect, test } from "@playwright/test";
import { VERCEL_STEGA_REGEX } from "@vercel/stega";
import { buildHeaderNavigation } from "../../src/components/sections/header/scripts/navigation";
import { resolveFooterContent } from "../../src/components/sections/footer/scripts/footer-content";
import { splitHeroHeadline } from "../../src/components/sections/hero/scripts/hero-content";
import { indexPageCopy } from "../../src/static-data";

const STEGA_SUFFIX = "\u200b\u200b\u200b\u200b\u200c\u200d\u2060\u200b";

test("header navigation follows the explicit primary link list", () => {
  const navigation = buildHeaderNavigation(indexPageCopy.header);

  expect(navigation.aboutLabel).toBe(indexPageCopy.header.labels.about);
  expect(navigation.primaryLinks.map((link) => link.href)).toEqual([
    ...indexPageCopy.header.primaryLinks,
  ]);

  const primaryHrefs = new Set(navigation.primaryLinks.map((link) => link.href));
  expect(navigation.aboutLinks.length).toBeGreaterThan(0);
  expect(navigation.aboutLinks.every((link) => link.href.startsWith("#about-"))).toBe(true);
  expect(navigation.aboutLinks.every((link) => !primaryHrefs.has(link.href))).toBe(true);
  expect(navigation.mobileLinks.map((link) => link.href)).toEqual([
    ...indexPageCopy.header.primaryLinks,
  ]);
});

test("footer columns stay stable when the copy items are reordered", () => {
  const shuffledFooter = {
    ...indexPageCopy.footer,
    items: [...indexPageCopy.footer.items].reverse(),
  };
  const content = resolveFooterContent(shuffledFooter);

  expect(content.explore.links.map((link) => link.label)).toEqual([
    ...indexPageCopy.footer.exploreLinks,
  ]);
  expect(content.about.links.map((link) => link.label)).toEqual([
    ...indexPageCopy.footer.aboutLinks,
  ]);
  expect(content.explore.label).toBe(indexPageCopy.footer.exploreLabel);
  expect(content.about.label).toBe(indexPageCopy.footer.aboutLabel);
  expect(content.copyright).toBe(indexPageCopy.footer.copyright);
  expect(content.disclosure).toBe(indexPageCopy.footer.disclosure);
});

test("hero headline keeps stega metadata intact when it is split", () => {
  const heading = splitHeroHeadline(`${indexPageCopy.hero.headline}${STEGA_SUFFIX}`);

  expect(VERCEL_STEGA_REGEX.test(heading.secondLine)).toBe(true);
  expect(heading.secondLine.endsWith(STEGA_SUFFIX)).toBe(true);
  expect(heading.firstLine).not.toContain("\u200b");
});
