import type { CopyLink, HeaderCopy } from "../../../../static-data/types";

export type HeaderNavigation = {
  readonly aboutLabel: string;
  readonly aboutLinks: readonly CopyLink[];
  readonly primaryLinks: readonly CopyLink[];
  readonly mobileLinks: readonly CopyLink[];
  readonly cta: CopyLink;
};

export function buildHeaderNavigation(copy: HeaderCopy): HeaderNavigation {
  const aboutLinks = copy.items.flatMap((item) =>
    item.meta ? [{ label: item.title, href: item.meta }] : [],
  );
  const aboutHrefs = new Set(aboutLinks.map((link) => link.href));
  const linkByLabel = new Map(copy.links.map((link) => [link.label, link]));
  const aboutLabel = copy.texts[0] ?? copy.cta.label;
  const primaryLabels = copy.texts.slice(1).filter((label) => label !== copy.cta.label);
  const primaryLinks = primaryLabels.flatMap((label) => {
    const link = linkByLabel.get(label);
    return link ? [link] : [];
  });
  const mobileLinks = primaryLinks.filter((link) => !aboutHrefs.has(link.href));

  return {
    aboutLabel,
    aboutLinks,
    primaryLinks,
    mobileLinks,
    cta: copy.cta,
  };
}
