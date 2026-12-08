import { VERCEL_STEGA_REGEX } from "@vercel/stega";
import { isValidHref } from "./href";

const VISIBLE_TEXT = VERCEL_STEGA_REGEX;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function readArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export function readOptionalText(
  value: unknown,
  fallback: string | undefined,
  maxLength: number,
  format?: (value: string) => boolean,
): string | undefined {
  if (typeof value !== "string") return fallback;

  const visible = value.replace(VISIBLE_TEXT, "").trim();
  if (visible.length === 0 || visible.length > maxLength) return fallback;
  if (visible.includes("<") || visible.includes(">")) return fallback;
  if (format && !format(visible)) return fallback;

  return value;
}

export function readText(
  value: unknown,
  fallback: string,
  maxLength: number,
  format?: (value: string) => boolean,
): string {
  return readOptionalText(value, fallback, maxLength, format) ?? fallback;
}

export function readTextList(
  value: unknown,
  fallback: readonly string[],
  maxLength: number,
): readonly string[] {
  const candidates = readArray(value);
  return fallback.map((item, index) => readText(candidates[index], item, maxLength));
}

export function readHref(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const candidate = value.replace(VISIBLE_TEXT, "").trim();
  return isValidHref(candidate) ? value : fallback;
}
