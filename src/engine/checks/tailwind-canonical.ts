import { findThemeName, parseRem, type TailwindTheme, type ThemeScale } from "./tailwind-theme";

export type CanonicalResult =
  | { readonly status: "canonical"; readonly suggestion: string }
  | { readonly status: "warning"; readonly reason: string }
  | { readonly status: "ignored" };

export type ClassToken = {
  readonly token: string;
  readonly offset: number;
};

type UtilityResolution =
  | { readonly resolution: "canonical"; readonly utility: string }
  | { readonly resolution: "warning"; readonly reason: string }
  | { readonly resolution: "ignored" };

const ARBITRARY_PATTERN = /^([a-zA-Z][a-zA-Z0-9-]*)-\[([^\]\n]+)\](?:\/([A-Za-z0-9.%_-]+))?$/;
const COLOR_PATTERN = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const MAX_CANONICAL_SPACING_STEP = 96;

const COLOR_ROOTS = new Set([
  "bg",
  "text",
  "border",
  "border-x",
  "border-y",
  "border-t",
  "border-r",
  "border-b",
  "border-l",
  "ring",
  "ring-offset",
  "fill",
  "stroke",
  "from",
  "via",
  "to",
  "outline",
  "decoration",
  "shadow",
  "accent",
  "caret",
]);

const SPACING_ROOTS = new Set([
  "p",
  "px",
  "py",
  "pt",
  "pr",
  "pb",
  "pl",
  "m",
  "mx",
  "my",
  "mt",
  "mr",
  "mb",
  "ml",
  "gap",
  "gap-x",
  "gap-y",
  "space-x",
  "space-y",
  "inset",
  "inset-x",
  "inset-y",
  "inset-s",
  "inset-e",
  "start",
  "end",
  "top",
  "right",
  "bottom",
  "left",
  "size",
  "basis",
  "translate-x",
  "translate-y",
]);

const NEGATIVE_ROOTS = new Set([
  "m",
  "mx",
  "my",
  "mt",
  "mr",
  "mb",
  "ml",
  "space-x",
  "space-y",
  "inset",
  "inset-x",
  "inset-y",
  "start",
  "end",
  "top",
  "right",
  "bottom",
  "left",
  "translate-x",
  "translate-y",
]);

const WIDTH_SCALES: Record<string, keyof TailwindTheme> = {
  w: "widths",
  "min-w": "minWidths",
  "max-w": "maxWidths",
};

const HEIGHT_SCALES: Record<string, keyof TailwindTheme> = {
  h: "heights",
  "min-h": "heights",
  "max-h": "heights",
};

const IGNORED: CanonicalResult = { status: "ignored" };

function formatStep(value: number): string {
  return String(Number(value.toFixed(4)));
}

function isCanonicalSpacingStep(step: number): boolean {
  if (!Number.isFinite(step) || step < 0 || step > MAX_CANONICAL_SPACING_STEP) {
    return false;
  }
  return Math.abs(step * 2 - Math.round(step * 2)) < 1e-6;
}

function spacingUtility(root: string, rem: number, theme: TailwindTheme): string | undefined {
  if (theme.spacingRem <= 0) return undefined;
  const step = rem / theme.spacingRem;
  if (rem === 0) return `${root}-0`;
  if (!isCanonicalSpacingStep(step)) return undefined;
  return `${root}-${formatStep(step)}`;
}

function scaleUtility(
  root: string,
  rem: number,
  scale: ThemeScale,
  theme: TailwindTheme,
): string | undefined {
  const name = findThemeName(scale, rem);
  if (name) return `${root}-${name}`;
  return spacingUtility(root, rem, theme);
}

function resolveLength(root: string, rem: number, theme: TailwindTheme): UtilityResolution {
  if (root === "text") {
    const name = findThemeName(theme.textSizes, rem);
    return name
      ? { resolution: "canonical", utility: `text-${name}` }
      : { resolution: "warning", reason: "no text size matches this value" };
  }

  if (root === "rounded" || root.startsWith("rounded-")) {
    const name = findThemeName(theme.radii, rem);
    return name
      ? { resolution: "canonical", utility: `${root}-${name}` }
      : { resolution: "warning", reason: "no radius token matches this value" };
  }

  const widthScale = WIDTH_SCALES[root];
  if (widthScale) {
    const name =
      findThemeName(theme[widthScale] as ThemeScale, rem) ?? findThemeName(theme.containers, rem);
    if (name) return { resolution: "canonical", utility: `${root}-${name}` };

    const utility = spacingUtility(root, rem, theme);
    return utility
      ? { resolution: "canonical", utility }
      : { resolution: "warning", reason: "no width scale matches this value" };
  }

  const heightScale = HEIGHT_SCALES[root];
  if (heightScale) {
    const utility = scaleUtility(root, rem, theme[heightScale] as ThemeScale, theme);
    return utility
      ? { resolution: "canonical", utility }
      : { resolution: "warning", reason: "no height scale matches this value" };
  }

  if (SPACING_ROOTS.has(root)) {
    const utility = spacingUtility(root, rem, theme);
    return utility
      ? { resolution: "canonical", utility }
      : { resolution: "warning", reason: "no spacing step matches this value" };
  }

  return { resolution: "ignored" };
}

function splitVariants(token: string): { variants: string; base: string } {
  let depth = 0;
  let lastColon = -1;

  for (let index = 0; index < token.length; index += 1) {
    const char = token[index];
    if (char === "[" || char === "(") depth += 1;
    else if (char === "]" || char === ")") depth = Math.max(0, depth - 1);
    else if (char === ":" && depth === 0) lastColon = index;
  }

  if (lastColon < 0) return { variants: "", base: token };
  return {
    variants: token.slice(0, lastColon + 1),
    base: token.slice(lastColon + 1),
  };
}

function withPrefix(
  variants: string,
  utility: string,
  negative: boolean,
  important: string,
): string {
  return `${variants}${negative ? "-" : ""}${utility}${important}`;
}

export function resolveClassToken(token: string, theme: TailwindTheme): CanonicalResult {
  const { variants, base } = splitVariants(token);
  let body = base;
  let important = "";

  if (body.endsWith("!")) {
    important = "!";
    body = body.slice(0, -1);
  } else if (body.startsWith("!")) {
    important = "!";
    body = body.slice(1);
  }

  let negative = false;
  if (body.startsWith("-")) {
    negative = true;
    body = body.slice(1);
  }

  const match = ARBITRARY_PATTERN.exec(body);
  if (!match) return IGNORED;

  const root = match[1] ?? "";
  const modifier = match[3] ? `/${match[3]}` : "";
  let rawValue = (match[2] ?? "").trim();

  if (rawValue.startsWith("-")) {
    negative = !negative;
    rawValue = rawValue.slice(1);
  }

  if (COLOR_ROOTS.has(root) && COLOR_PATTERN.test(rawValue)) {
    const colorName = theme.colors.get(rawValue.toLowerCase());
    if (!colorName) return IGNORED;
    if (negative) {
      return { status: "warning", reason: "this color utility does not support negative values" };
    }
    return {
      status: "canonical",
      suggestion: withPrefix(variants, `${root}-${colorName}${modifier}`, false, important),
    };
  }

  const rem = parseRem(rawValue);
  if (rem === undefined) return IGNORED;

  const resolution = resolveLength(root, Math.abs(rem), theme);
  if (resolution.resolution === "ignored") return IGNORED;
  if (resolution.resolution === "warning") {
    return { status: "warning", reason: resolution.reason };
  }

  if (negative && !NEGATIVE_ROOTS.has(root)) {
    return { status: "warning", reason: "this utility does not support negative values" };
  }

  return {
    status: "canonical",
    suggestion: withPrefix(variants, `${resolution.utility}${modifier}`, negative, important),
  };
}

export function splitClassTokens(value: string): ClassToken[] {
  const tokens: ClassToken[] = [];
  let index = 0;

  while (index < value.length) {
    while (index < value.length && /\s/.test(value[index] ?? "")) index += 1;
    if (index >= value.length) break;

    const start = index;
    while (index < value.length && !/\s/.test(value[index] ?? "")) index += 1;

    tokens.push({ token: value.slice(start, index), offset: start });
  }

  return tokens;
}
