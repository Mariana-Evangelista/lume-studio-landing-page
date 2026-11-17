import type {
  HeaderContent,
  HeaderLink,
  HeaderMobileItem,
} from "../../types/header";
import type { SectionId } from "../../types/page-spec";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("header", [
  "brand",
  "desktopNavigation",
  "cta",
  "mobileMenu",
]);

const sectionHref = (id: SectionId): string => `#${id}`;

const ABOUT_IDS = [
  "about-introduction",
  "about-classes",
  "about-first-visit",
  "about-instructors",
  "about-testimonials",
] as const satisfies readonly SectionId[];

/**
 * Anchor order mirrors `content.sections` so the mobile panel keeps the
 * prototype's hierarchy while every destination stays PageSpec-owned.
 */
const MOBILE_ANCHORS = [
  {
    href: sectionHref("hero"),
    spacing: "top",
    dividerAfter: true,
  },
  {
    href: sectionHref("about-introduction"),
    spacing: "lead",
    dividerAfter: false,
  },
  {
    href: sectionHref("about-introduction"),
    spacing: "sub",
    dividerAfter: false,
  },
  {
    href: sectionHref("about-classes"),
    spacing: "sub",
    dividerAfter: false,
  },
  {
    href: sectionHref("about-first-visit"),
    spacing: "sub",
    dividerAfter: false,
  },
  {
    href: sectionHref("about-instructors"),
    spacing: "sub",
    dividerAfter: false,
  },
  {
    href: sectionHref("about-testimonials"),
    spacing: "sub",
    dividerAfter: true,
  },
  {
    href: sectionHref("pricing"),
    spacing: "top",
    dividerAfter: true,
  },
  {
    href: sectionHref("faq"),
    spacing: "top",
    dividerAfter: false,
  },
] as const satisfies readonly Omit<HeaderMobileItem, "label">[];

const buildLinks = (
  labels: readonly string[],
  ids: readonly SectionId[],
): HeaderLink[] => {
  if (labels.length !== ids.length) {
    throw new Error(
      `Header navigation expects ${ids.length} labels but received ${labels.length}. Update page-spec.json.`,
    );
  }

  return ids.map((id, index) => ({
    label: labels[index],
    href: sectionHref(id),
  }));
};

const aboutItems = buildLinks(copy.desktopNavigation.aboutUs.items, ABOUT_IDS);

if (copy.mobileMenu.items.length !== MOBILE_ANCHORS.length) {
  throw new Error(
    `Mobile navigation expects ${MOBILE_ANCHORS.length} labels but received ${copy.mobileMenu.items.length}. Update page-spec.json.`,
  );
}

const mobileItems: HeaderMobileItem[] = MOBILE_ANCHORS.map((anchor, index) => ({
  label: copy.mobileMenu.items[index],
  href: anchor.href,
  spacing: anchor.spacing,
  dividerAfter: anchor.dividerAfter,
}));

/** Header copy paired with PageSpec-owned anchor destinations. */
export const headerContent: HeaderContent = {
  brand: copy.brand,
  cta: copy.cta,
  desktopNavigation: {
    home: {
      label: copy.desktopNavigation.home,
      href: sectionHref("hero"),
    },
    about: {
      label: copy.desktopNavigation.aboutUs.label,
      items: aboutItems,
    },
    pricing: {
      label: copy.desktopNavigation.pricing,
      href: sectionHref("pricing"),
    },
    faq: {
      label: copy.desktopNavigation.faq,
      href: sectionHref("faq"),
    },
  },
  mobileMenu: {
    openLabel: copy.mobileMenu.openLabel,
    cta: copy.mobileMenu.cta,
    items: mobileItems,
  },
};
