import type { VisitDetailsCopy } from "../../../../static-data/types";

export type VisitDetail = {
  readonly label: string;
  readonly value: string;
  readonly href?: string;
};

export const visitMapAlt =
  "Illustrated map marking Lume Studio on South Congress Avenue in Austin.";

export function resolveVisitDetails(copy: VisitDetailsCopy): readonly VisitDetail[] {
  const linkByLabel = new Map(copy.links.map((link) => [link.label, link]));

  return copy.items.map((item) => {
    const value = item.body ?? item.title;
    const link = linkByLabel.get(value);

    return link ? { label: item.title, value, href: link.href } : { label: item.title, value };
  });
}
