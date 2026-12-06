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
  const linkByHref = new Map(copy.links.map((link) => [link.href, link]));
  const primaryLinks = copy.primaryLinks.flatMap((href) => {
    const link = linkByHref.get(href);
    return link ? [link] : [];
  });
  const mobileLinks = primaryLinks.filter((link) => !aboutHrefs.has(link.href));

  return {
    aboutLabel: copy.labels.about,
    aboutLinks,
    primaryLinks,
    mobileLinks,
    cta: copy.cta,
  };
}
