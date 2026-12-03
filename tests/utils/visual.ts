import { expect, type Locator, type Page } from "@playwright/test";

export type MotionState = {
  readonly motionEnabled: boolean;
  readonly prefersReducedMotion: boolean;
};

function parseDurationToMilliseconds(value: string): number {
  const trimmed = value.trim();

  if (trimmed.endsWith("ms")) return Number.parseFloat(trimmed);
  if (trimmed.endsWith("s")) return Number.parseFloat(trimmed) * 1000;

  return Number.parseFloat(trimmed);
}

export async function scrollSectionIntoView(page: Page, sectionId: string): Promise<Locator> {
  const section = page.locator(`#${sectionId}`);
  await section.scrollIntoViewIfNeeded();
  return section;
}

export async function expectFirstRevealTargetRevealed(section: Locator): Promise<void> {
  const target = section.locator("[data-reveal]").first();
  await target.scrollIntoViewIfNeeded();
  await expect(target).toHaveClass(/is-revealed/);
}

export async function expectRevealTargetsRevealed(section: Locator): Promise<void> {
  const targets = section.locator("[data-reveal]");
  const count = await targets.count();

  for (let index = 0; index < count; index += 1) {
    const target = targets.nth(index);
    await target.scrollIntoViewIfNeeded();
    await expect(target).toHaveClass(/is-revealed/);
  }
}

export async function expectFirstDriftTargetDrifted(section: Locator): Promise<void> {
  const target = section.locator("[data-drift]").first();
  await target.scrollIntoViewIfNeeded();
  await expect(target).toHaveClass(/is-drifted/);
}

export async function readMotionState(page: Page): Promise<MotionState> {
  return page.evaluate(() => ({
    motionEnabled: document.documentElement.classList.contains("motion"),
    prefersReducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));
}

export async function waitForMotionEnabled(page: Page): Promise<void> {
  await expect.poll(async () => (await readMotionState(page)).motionEnabled).toBe(true);
}

export async function readAnimationDurationMs(target: Locator): Promise<number> {
  const duration = await target.evaluate((node) => window.getComputedStyle(node).animationDuration);
  return parseDurationToMilliseconds(duration.split(",")[0] ?? "0");
}

export async function readOpacity(target: Locator): Promise<number> {
  const opacity = await target.evaluate((node) => window.getComputedStyle(node).opacity);
  return Number.parseFloat(opacity);
}
