import type { PageSpecV2 } from "../schemas";
import { isRecord } from "./copy-content";

export const DEFAULT_NOT_FOUND_COPY = {
  title: "Page not found",
  description: "The page you are looking for does not exist or has moved.",
  backHome: "Back to home",
} as const;

export function notFoundCopyForLocale(
  notFound: PageSpecV2["notFound"],
  locale: string,
  defaultLocale: string,
): Record<string, string> {
  const copy = notFound?.copy ?? {};
  const localized = copy[locale] ?? copy[defaultLocale] ?? {};

  return { ...DEFAULT_NOT_FOUND_COPY, ...localized };
}

export function withNotFoundContent(
  copy: Record<string, unknown>,
  notFound: PageSpecV2["notFound"],
  locale: string,
  defaultLocale: string,
  hasNotFoundPage: boolean,
): Record<string, unknown> {
  if (!hasNotFoundPage) return copy;

  const existing = isRecord(copy.notFound) ? copy.notFound : {};
  const localized = notFound?.copy?.[locale] ?? notFound?.copy?.[defaultLocale] ?? {};

  return {
    ...copy,
    notFound: { ...DEFAULT_NOT_FOUND_COPY, ...existing, ...localized },
  };
}
