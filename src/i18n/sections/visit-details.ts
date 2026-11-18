import type { VisitHoursCopy } from "../../types/page-spec";
import type {
  VisitContact,
  VisitDetailsContent,
  VisitHoursRow,
} from "../../types/visit-details";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("visit-details", [
  "eyebrow",
  "heading",
  "intro",
  "hours",
  "studio",
  "email",
  "instagram",
  "map",
]);

const HOUR_KEYS = ["mondayToFriday", "saturday", "sunday"] as const;

/**
 * The PageSpec stores only the opening times, so the day labels are derived
 * from the hours keys instead of being authored a second time in a component.
 */
const humanizeHourKey = (key: string): string =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (segment) => segment.toUpperCase())
    .replace(/\bTo\b/g, "to");

const buildHourRows = (hours: VisitHoursCopy): VisitHoursRow[] =>
  HOUR_KEYS.map((key) => ({
    label: humanizeHourKey(key),
    value: hours[key],
  }));

const buildContact = (
  contact: { readonly label: string; readonly value: string },
  toHref: (value: string) => string,
): VisitContact => ({
  label: contact.label,
  value: contact.value,
  href: toHref(contact.value),
});

const toMailto = (value: string): string => `mailto:${value}`;

const toInstagramProfile = (value: string): string =>
  `https://www.instagram.com/${value.replace(/^@/, "")}/`;

/** Visit copy with derived day labels and PageSpec-owned contact destinations. */
export const visitDetailsContent: VisitDetailsContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  hours: {
    label: copy.hours.label,
    rows: buildHourRows(copy.hours),
  },
  studio: {
    label: copy.studio.label,
    address: copy.studio.address,
    note: copy.studio.note,
  },
  email: buildContact(copy.email, toMailto),
  instagram: buildContact(copy.instagram, toInstagramProfile),
  map: {
    alt: copy.map.alt,
    studioLabel: copy.map.studioLabel,
    streetLabel: copy.map.streetLabel,
    placeholderLabel: copy.map.placeholderLabel,
  },
};
