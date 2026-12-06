import { expect, test } from "@playwright/test";
import { buildHeaderNavigation } from "../../src/components/sections/header/scripts/navigation";
import { resolveFooterContent } from "../../src/components/sections/footer/scripts/footer-content";
import { indexPageCopy } from "../../src/static-data";

test("header navigation follows the explicit primary link list", () => {
  const navigation = buildHeaderNavigation(indexPageCopy.header);

  expect(navigation.aboutLabel).toBe(indexPageCopy.header.labels.about);
  expect(navigation.primaryLinks.map((link) => link.href)).toEqual([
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
