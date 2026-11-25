export type ThemeScale = {
  readonly defaults: ReadonlyMap<string, string>;
  readonly custom: Map<string, string>;
};

export type TailwindTheme = {
  spacingRem: number;
  containers: ThemeScale;
  textSizes: ThemeScale;
  radii: ThemeScale;
  widths: ThemeScale;
  minWidths: ThemeScale;
  maxWidths: ThemeScale;
  heights: ThemeScale;
  colors: Map<string, string>;
};

const DEFAULT_CONTAINERS = [
  ["3xs", "16rem"],
  ["2xs", "18rem"],
  ["xs", "20rem"],
  ["sm", "24rem"],
  ["md", "28rem"],
  ["lg", "32rem"],
  ["xl", "36rem"],
  ["2xl", "42rem"],
  ["3xl", "48rem"],
  ["4xl", "56rem"],
  ["5xl", "64rem"],
  ["6xl", "72rem"],
  ["7xl", "80rem"],
] as const;

const DEFAULT_TEXT_SIZES = [
  ["xs", "0.75rem"],
  ["sm", "0.875rem"],
  ["base", "1rem"],
  ["lg", "1.125rem"],
  ["xl", "1.25rem"],
  ["2xl", "1.5rem"],
  ["3xl", "1.875rem"],
  ["4xl", "2.25rem"],
  ["5xl", "3rem"],
  ["6xl", "3.75rem"],
  ["7xl", "4.5rem"],
  ["8xl", "6rem"],
  ["9xl", "8rem"],
] as const;

const DEFAULT_RADII = [
  ["xs", "0.125rem"],
  ["sm", "0.25rem"],
  ["md", "0.375rem"],
  ["lg", "0.5rem"],
  ["xl", "0.75rem"],
  ["2xl", "1rem"],
  ["3xl", "1.5rem"],
  ["4xl", "2rem"],
] as const;

const DEFAULT_SPACING_REM = 0.25;
const COLOR_PATTERN = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const DECLARATION_PATTERN = /--([a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g;

function createScale(entries: readonly (readonly [string, string])[] = []): ThemeScale {
  return { defaults: new Map(entries), custom: new Map() };
}

export function createDefaultTheme(): TailwindTheme {
  return {
    spacingRem: DEFAULT_SPACING_REM,
    containers: createScale(DEFAULT_CONTAINERS),
    textSizes: createScale(DEFAULT_TEXT_SIZES),
    radii: createScale(DEFAULT_RADII),
    widths: createScale(),
    minWidths: createScale(),
    maxWidths: createScale(),
    heights: createScale(),
    colors: new Map(),
  };
}

export function parseRem(value: string): number | undefined {
  const match = /^(-?\d*\.?\d+)(rem|em|px)?$/.exec(value.trim().toLowerCase());
  if (!match) return undefined;

  const numeric = Number.parseFloat(match[1] ?? "");
  if (!Number.isFinite(numeric)) return undefined;

  return (match[2] ?? "rem") === "px" ? numeric / 16 : numeric;
}

export function themeValueMatches(rawValue: string, rem: number): boolean {
  const parsed = parseRem(rawValue);
  return parsed !== undefined && Math.abs(parsed - rem) < 1e-6;
}

export function findThemeName(scale: ThemeScale, rem: number): string | undefined {
  for (const [name, rawValue] of scale.custom) {
    if (themeValueMatches(rawValue, rem)) return name;
  }

  for (const [name, rawValue] of scale.defaults) {
    if (scale.custom.has(name)) continue;
    if (themeValueMatches(rawValue, rem)) return name;
  }

  return undefined;
}

function applyScaleDeclaration(scale: ThemeScale, name: string, value: string): void {
  scale.custom.set(name, value);
}

function applyDeclaration(theme: TailwindTheme, name: string, value: string): void {
  if (name === "spacing") {
    const spacing = parseRem(value);
    if (spacing !== undefined && spacing > 0) theme.spacingRem = spacing;
    return;
  }

  if (name.startsWith("container-")) {
    applyScaleDeclaration(theme.containers, name.slice("container-".length), value);
    return;
  }

  if (name.startsWith("text-")) {
    const tokenName = name.slice("text-".length);
    if (!tokenName.includes("--")) applyScaleDeclaration(theme.textSizes, tokenName, value);
    return;
  }

  if (name.startsWith("radius-")) {
    applyScaleDeclaration(theme.radii, name.slice("radius-".length), value);
    return;
  }

  if (name.startsWith("min-width-")) {
    applyScaleDeclaration(theme.minWidths, name.slice("min-width-".length), value);
    return;
  }

  if (name.startsWith("max-width-")) {
    applyScaleDeclaration(theme.maxWidths, name.slice("max-width-".length), value);
    return;
  }

  if (name.startsWith("width-")) {
    applyScaleDeclaration(theme.widths, name.slice("width-".length), value);
    return;
  }

  if (name.startsWith("height-")) {
    applyScaleDeclaration(theme.heights, name.slice("height-".length), value);
    return;
  }

  if (name.startsWith("color-")) {
    const color = value.trim().toLowerCase();
    if (COLOR_PATTERN.test(color)) {
      theme.colors.set(color, name.slice("color-".length));
    }
  }
}

export function parseThemeCss(source: string): TailwindTheme {
  const theme = createDefaultTheme();
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  let match: RegExpExecArray | null;

  DECLARATION_PATTERN.lastIndex = 0;
  while ((match = DECLARATION_PATTERN.exec(css)) !== null) {
    applyDeclaration(theme, match[1] ?? "", (match[2] ?? "").trim());
  }

  return theme;
}
