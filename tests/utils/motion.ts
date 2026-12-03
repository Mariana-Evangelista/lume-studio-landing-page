import { expect, type Locator, type Page } from "@playwright/test";

async function revealMatching(targets: Locator, revealedClass: string): Promise<void> {
  const count = await targets.count();

  for (let index = 0; index < count; index += 1) {
    const target = targets.nth(index);
    if (!(await target.isVisible())) continue;
    await target.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(target).toHaveClass(new RegExp(`\\b${revealedClass}\\b`));
  }
}

export async function revealSection(page: Page, sectionId: string): Promise<void> {
  await revealMatching(page.locator(`#${sectionId} [data-reveal]`), "is-revealed");
  await revealMatching(page.locator(`#${sectionId} [data-drift]`), "is-drifted");
}
