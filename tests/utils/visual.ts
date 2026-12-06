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

async function scrollTargetIntoCenter(target: Locator): Promise<void> {
  await target.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
}

async function expectTargetsRevealed(targets: Locator, revealedClass: string): Promise<void> {
  const count = await targets.count();

  for (let index = 0; index < count; index += 1) {
    const target = targets.nth(index);

    if (!(await target.isVisible())) continue;

    await scrollTargetIntoCenter(target);
    await expect(target).toHaveClass(new RegExp(`\\b${revealedClass}\\b`));
  }
}

export async function scrollSectionIntoView(page: Page, sectionId: string): Promise<Locator> {
  const section = page.locator(`#${sectionId}`);
  await section.scrollIntoViewIfNeeded();
  return section;
}

export async function expectRevealTargetsRevealed(section: Locator): Promise<void> {
  await expectTargetsRevealed(section.locator("[data-reveal]"), "is-revealed");
}

export async function expectDriftTargetsDrifted(section: Locator): Promise<void> {
  await expectTargetsRevealed(section.locator("[data-drift]"), "is-drifted");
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

export async function readAnimationDelayMs(target: Locator): Promise<number> {
  const delay = await target.evaluate((node) => window.getComputedStyle(node).animationDelay);
  return parseDurationToMilliseconds(delay.split(",")[0] ?? "0");
}

export async function readOpacity(target: Locator): Promise<number> {
  const opacity = await target.evaluate((node) => window.getComputedStyle(node).opacity);
  return Number.parseFloat(opacity);
}
