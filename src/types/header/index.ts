import type { ButtonSize } from "../global";

/** Visual weight of a mobile-menu entry relative to its neighbours. */
export type HeaderMobileItemSpacing = "top" | "lead" | "sub";

export interface HeaderLink {
  readonly label: string;
  readonly href: string;
}

export interface HeaderAboutMenu {
  readonly label: string;
  readonly items: readonly HeaderLink[];
}

export interface HeaderDesktopNavigation {
  readonly home: HeaderLink;
  readonly about: HeaderAboutMenu;
  readonly pricing: HeaderLink;
  readonly faq: HeaderLink;
}

export interface HeaderMobileItem extends HeaderLink {
  readonly spacing: HeaderMobileItemSpacing;
  readonly dividerAfter: boolean;
}

export interface HeaderMobileMenu {
  readonly openLabel: string;
  readonly cta: string;
  readonly items: readonly HeaderMobileItem[];
}

/** PageSpec copy resolved into renderable links for the header section. */
export interface HeaderContent {
  readonly brand: string;
  readonly cta: string;
  readonly desktopNavigation: HeaderDesktopNavigation;
  readonly mobileMenu: HeaderMobileMenu;
}

export interface BookingCtaProps {
  readonly label: string;
  readonly size?: ButtonSize;
  readonly class?: string;
}

export interface AboutDropdownProps {
  readonly about: HeaderAboutMenu;
}
