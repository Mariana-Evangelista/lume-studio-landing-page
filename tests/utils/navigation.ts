import { expect, type Locator, type Page } from "@playwright/test";
import { pages } from "../../src/static-data/pages";

export type SitePage = (typeof pages)[number];

export const indexPageDefinition: SitePage = pages[0]!;

export const siteRoutePaths: readonly string[] = pages.map((page) => page.path);

export async function openPath(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: "domcontentloaded" });
}

export async function openIndexPage(page: Page): Promise<void> {
  await openPath(page, indexPageDefinition.path);
}

export function sectionLocator(page: Page, sectionId: string): Locator {
  return page.locator(`#${sectionId}`);
}

function compactText(value: string): string {
  return value.replace(/\s+/g, "").toLocaleLowerCase();
}

export async function expectCompactText(locator: Locator, expected: string): Promise<void> {
  const actual = await locator.evaluate((node) =>
    (node.textContent ?? "").replace(/\s+/g, "").toLocaleLowerCase(),
  );

  expect(actual).toBe(compactText(expected));
}

export async function expectIndexSectionsRendered(page: Page): Promise<void> {
  for (const sectionId of indexPageDefinition.sections) {
    await expect(sectionLocator(page, sectionId)).toHaveCount(1);
  }
}

export async function expectSectionSequence(page: Page): Promise<void> {
  const renderedSections = await page
    .locator("[data-section]")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-section")));

  expect(renderedSections).toEqual([...indexPageDefinition.sections]);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );

  expect(overflow).toBeLessThanOrEqual(1);
}

export async function expectInternalTargetsResolve(page: Page): Promise<void> {
  const hrefs = await page
    .locator('a[href^="#"]')
    .evaluateAll((nodes) =>
      Array.from(
        new Set(
          nodes
            .map((node) => node.getAttribute("href") ?? "")
            .filter((href) => href.length > 1 && !href.startsWith("#!")),
        ),
      ),
    );

  expect(hrefs.length).toBeGreaterThan(0);

  for (const href of hrefs) {
    await expect(page.locator(href)).toHaveCount(1);
  }
}
