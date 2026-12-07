import type { VisitDetailsCopy } from "../../../../static-data/types";

export type VisitDetail = {
  readonly label: string;
  readonly value: string;
  readonly href?: string;
};

export function resolveVisitDetails(copy: VisitDetailsCopy): readonly VisitDetail[] {
  const items = copy.items.map((item) => ({
    label: item.title,
    value: item.body ?? item.title,
  }));
  const contacts = [copy.contacts.phone, copy.contacts.email].map((contact) => ({
    label: contact.title,
    value: contact.label,
    href: contact.href,
  }));

  return [...items, ...contacts];
}

export function resolveVisitMapAlt(copy: VisitDetailsCopy): string {
  return copy.mediaAlt[0] ?? "";
}
