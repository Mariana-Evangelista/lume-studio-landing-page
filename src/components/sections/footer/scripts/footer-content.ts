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

function toTitleCase(value: string): string {
  return value
    .toLocaleLowerCase()
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toLocaleUpperCase() + word.slice(1) : word))
    .join(" ");
}

function toNavigationLinks(items: readonly CopyItem[]): readonly CopyLink[] {
  return items.flatMap((item) => (item.meta ? [{ label: item.title, href: item.meta }] : []));
}

function resolveAboutLabel(copy: FooterCopy): string {
  const candidate = copy.texts.find(
    (text) =>
      text === text.toLocaleUpperCase() &&
      text !== copy.eyebrow &&
      !copy.items.some((item) => item.title === text) &&
      !copy.links.some((link) => link.label === text),
  );

  return toTitleCase(candidate ?? copy.eyebrow);
}

function resolveContacts(copy: FooterCopy): readonly FooterContactLink[] {
  const email = copy.links.find((link) => link.href.startsWith("mailto:"));
  const instagram = copy.links.find((link) => link.href.startsWith("https://www.instagram.com"));

  return [
    ...(email ? [{ ...email, kind: "email" as const }] : []),
    ...(instagram ? [{ ...instagram, kind: "instagram" as const }] : []),
  ];
}

export function resolveFooterContent(copy: FooterCopy): FooterContent {
  const links = toNavigationLinks(copy.items);
  const [classes, , , , studio, yourFirstVisit, instructors, reviews] = links;
  const aboutLinks = [studio, classes, yourFirstVisit, instructors, reviews].filter(
    (link): link is CopyLink => Boolean(link),
  );

  return {
    explore: {
      label: toTitleCase(copy.eyebrow),
      links: links.slice(0, 4),
    },
    about: {
      label: resolveAboutLabel(copy),
      links: aboutLinks,
    },
    contacts: resolveContacts(copy),
    cta: copy.cta,
    copyright: copy.paragraphs[1] ?? copy.paragraphs[0] ?? "",
    disclosure: copy.paragraphs[2] ?? "",
  };
}
