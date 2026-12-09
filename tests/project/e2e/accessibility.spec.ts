import { expect, test } from "@playwright/test";
import { openIndexPage } from "../../utils/navigation";

type Rgb = readonly [number, number, number];

function parseHex(value: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!match?.[1]) throw new Error(`Unsupported color value: ${value}`);
  const hex = match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

function luminance([red, green, blue]: Rgb): number {
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrast(first: Rgb, second: Rgb): number {
  const light = Math.max(luminance(first), luminance(second));
  const dark = Math.min(luminance(first), luminance(second));
  return (light + 0.05) / (dark + 0.05);
}

test("muted text reaches AAA contrast on every surface token", async ({ page }) => {
  await openIndexPage(page);

  const ratios = await page.evaluate(() => {
    const read = (token: string): string =>
      getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    const tokens = ["--color-surface", "--color-surface-warm", "--color-surface-canvas"];

    return {
      muted: read("--color-muted"),
      surfaces: Object.fromEntries(tokens.map((token) => [token, read(token)])),
    };
  });

  const muted = parseHex(ratios.muted);
  for (const value of Object.values(ratios.surfaces)) {
    expect(contrast(muted, parseHex(value))).toBeGreaterThanOrEqual(7);
  }
});

test("pricing links expose a unique accessible name per plan", async ({ page }) => {
  await openIndexPage(page);

  const names = await page
    .locator('section#pricing a[data-cta][href^="mailto:"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("aria-label") ?? node.textContent?.trim() ?? ""),
    );

  expect(names).toHaveLength(3);
  expect(new Set(names).size).toBe(names.length);
  expect(names.join(" ")).toContain("Small Group 1x");
  expect(names.join(" ")).toContain("Small Group 2x");
  expect(names.join(" ")).toContain("Private Session");
});
