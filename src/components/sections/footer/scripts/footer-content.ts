import type { CopyItem, CopyLink, FooterCopy } from "../../../../static-data/types";

export type FooterNavigationColumn = {
  readonly label: string;
  readonly links: readonly CopyLink[];
};

export type FooterContactKind = "email" | "instagram";

export type FooterContactLink = CopyLink & {
  readonly kind: FooterContactKind;
};

export type FooterContent = {
  readonly explore: FooterNavigationColumn;
  readonly about: FooterNavigationColumn;
  readonly contacts: readonly FooterContactLink[];
  readonly cta: CopyLink;
  readonly copyright: string;
  readonly disclosure: string;
};

function toNavigationLinks(items: readonly CopyItem[]): readonly CopyLink[] {
  return items.flatMap((item) => (item.meta ? [{ label: item.title, href: item.meta }] : []));
}

function selectLinks(links: readonly CopyLink[], labels: readonly string[]): readonly CopyLink[] {
  const linkByLabel = new Map(links.map((link) => [link.label, link]));

  return labels.flatMap((label) => {
    const link = linkByLabel.get(label);
    return link ? [link] : [];
  });
}

function resolveContacts(links: readonly CopyLink[]): readonly FooterContactLink[] {
  const email = links.find((link) => link.href.startsWith("mailto:"));
  const instagram = links.find((link) => link.href.startsWith("https://www.instagram.com/"));

  return [
    ...(email ? [{ ...email, kind: "email" as const }] : []),
    ...(instagram ? [{ ...instagram, kind: "instagram" as const }] : []),
  ];
}

export function resolveFooterContent(copy: FooterCopy): FooterContent {
  const links = toNavigationLinks(copy.items);

  return {
    explore: {
      label: copy.exploreLabel,
      links: selectLinks(links, copy.exploreLinks),
    },
    about: {
      label: copy.aboutLabel,
      links: selectLinks(links, copy.aboutLinks),
    },
    contacts: resolveContacts(copy.links),
    cta: copy.cta,
    copyright: copy.copyright,
    disclosure: copy.disclosure,
  };
}
