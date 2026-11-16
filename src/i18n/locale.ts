/** The project ships one locale; routing stays URL-based without per-locale copy. */
export const DEFAULT_LOCALE = "en-US" as const;

export const LOCALES = [DEFAULT_LOCALE] as const;

export type Locale = (typeof LOCALES)[number];

export const isLocale = (value: string): value is Locale =>
  (LOCALES as readonly string[]).includes(value);
