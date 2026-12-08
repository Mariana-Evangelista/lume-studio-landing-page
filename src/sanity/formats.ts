const PHONE_CHARACTERS = /^\+?[0-9() .-]+$/;
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const INSTAGRAM = /^@?[A-Za-z0-9._]{1,30}$/;
const AMOUNT = /^\$\d[\d,]*$/;
const PERIOD = /^[A-Z][A-Z /-]{2,39}$/;

export type ContactKind = "phone" | "email" | "instagram";

export function isPhoneLabel(value: string): boolean {
  const candidate = value.trim();
  if (!PHONE_CHARACTERS.test(candidate)) return false;
  return (candidate.match(/\d/g) ?? []).length >= 7;
}

export function isEmailLabel(value: string): boolean {
  return EMAIL.test(value.trim());
}

export function isInstagramLabel(value: string): boolean {
  return INSTAGRAM.test(value.trim());
}

export function isAmount(value: string): boolean {
  return AMOUNT.test(value.trim());
}

export function isPeriod(value: string): boolean {
  return PERIOD.test(value.trim());
}

export function isValidContactLabel(kind: ContactKind, value: string): boolean {
  if (kind === "phone") return isPhoneLabel(value);
  if (kind === "email") return isEmailLabel(value);
  return isInstagramLabel(value);
}

export const CONTACT_LABEL_MESSAGES: Record<ContactKind, string> = {
  phone: "Use a phone number with at least 7 digits, spaces, parentheses or dashes.",
  email: "Use a valid email address.",
  instagram: "Use an Instagram handle like @studio or studio.",
};

export const TEXT_HTML_MESSAGE = "Text must not contain HTML.";
export const AMOUNT_MESSAGE = "Use a currency amount like $189.";
export const PERIOD_MESSAGE = "Use an uppercase period like PER MONTH or ONE VISIT.";
