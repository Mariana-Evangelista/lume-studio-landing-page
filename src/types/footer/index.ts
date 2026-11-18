/** Navigation groups rendered by the site footer. */
export type FooterLinkGroupId = "studio" | "about";

/** In-page link resolved from PageSpec copy and a real section anchor. */
export interface FooterLink {
  readonly label: string;
  readonly href: string;
}

/** One labelled footer navigation column. */
export interface FooterLinkGroup {
  readonly id: FooterLinkGroupId;
  readonly heading: string;
  readonly items: readonly FooterLink[];
}

/** Contact value whose destination is derived from the PageSpec value. */
export interface FooterContactLink {
  readonly label: string;
  readonly href: string;
}

/** Supported social networks, in PageSpec order. */
export type FooterSocialIcon = "instagram" | "x" | "youtube";

/**
 * A social entry. `href` is present only when the PageSpec provides the
 * destination; the remaining networks stay as inert visual placeholders.
 */
export interface FooterSocialLink {
  readonly label: string;
  readonly icon: FooterSocialIcon;
  readonly href?: string;
}

/** Contact column content in the prototype order. */
export interface FooterContactContent {
  readonly heading: string;
  readonly socialLinks: readonly FooterSocialLink[];
  readonly email: FooterContactLink;
  readonly instagram: FooterContactLink;
  readonly cta: string;
}

/** PageSpec copy resolved into renderable footer content. */
export interface FooterContent {
  readonly brand: string;
  readonly promise: string;
  readonly studioLinks: FooterLinkGroup;
  readonly aboutLinks: FooterLinkGroup;
  readonly contact: FooterContactContent;
  readonly copyright: string;
  readonly legalLinks: readonly string[];
}

export interface FooterNavColumnProps {
  readonly group: FooterLinkGroup;
  /** Mobile-only link layout; the column always stacks from `md` up. */
  readonly columns?: 1 | 2;
}

export interface FooterContactProps {
  readonly contact: FooterContactContent;
}

export interface FooterSocialProps {
  readonly links: readonly FooterSocialLink[];
}
