import type {
  FooterContent,
  FooterLink,
  FooterLinkGroup,
  FooterSocialIcon,
  FooterSocialLink,
} from "../../types/footer";
import type { SectionId } from "../../types/page-spec";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("footer", [
  "brand",
  "promise",
  "studioLinks",
  "aboutLinks",
  "contact",
  "copyright",
  "legalLinks",
]);

const sectionHref = (id: SectionId): string => `#${id}`;

/** Destinations follow the footer item order declared in page-spec.json. */
const STUDIO_ANCHORS = [
  "hero",
  "pricing",
  "faq",
  "visit-details",
] as const satisfies readonly SectionId[];

const ABOUT_ANCHORS = [
  "about-introduction",
  "about-classes",
  "about-first-visit",
  "about-instructors",
  "about-testimonials",
] as const satisfies readonly SectionId[];

const SOCIAL_ICONS = [
  "instagram",
  "x",
  "youtube",
] as const satisfies readonly FooterSocialIcon[];

const buildLinks = (
  labels: readonly string[],
  anchors: readonly SectionId[],
): FooterLink[] => {
  if (labels.length !== anchors.length) {
    throw new Error(
      `Footer navigation expects ${anchors.length} labels but received ${labels.length}. Update page-spec.json.`,
    );
  }

  return anchors.map((anchor, index) => ({
    label: labels[index],
    href: sectionHref(anchor),
  }));
};

const buildGroup = (
  id: FooterLinkGroup["id"],
  group: { readonly heading: string; readonly items: readonly string[] },
  anchors: readonly SectionId[],
): FooterLinkGroup => ({
  id,
  heading: group.heading,
  items: buildLinks(group.items, anchors),
});

const toInstagramProfile = (handle: string): string =>
  `https://www.instagram.com/${handle.replace(/^@/, "")}/`;

const instagramProfile = toInstagramProfile(copy.contact.instagram);

/**
 * The PageSpec names the three networks in order but only supplies an
 * Instagram destination. The other entries keep their visible label and
 * icon while staying inert until the studio approves those profiles.
 */
const socialLinks: FooterSocialLink[] = SOCIAL_ICONS.map((icon, index) => {
  const label = copy.contact.socialLinks[index];

  if (!label) {
    throw new Error(
      `Footer social links expect ${SOCIAL_ICONS.length} labels. Update page-spec.json.`,
    );
  }

  return {
    label,
    icon,
    href: icon === "instagram" ? instagramProfile : undefined,
  };
});

if (copy.contact.socialLinks.length !== SOCIAL_ICONS.length) {
  throw new Error(
    `Footer social links expect ${SOCIAL_ICONS.length} labels but received ${copy.contact.socialLinks.length}. Update page-spec.json.`,
  );
}

/** Footer copy paired with PageSpec-owned destinations. */
export const footerContent: FooterContent = {
  brand: copy.brand,
  promise: copy.promise,
  studioLinks: buildGroup("studio", copy.studioLinks, STUDIO_ANCHORS),
  aboutLinks: buildGroup("about", copy.aboutLinks, ABOUT_ANCHORS),
  contact: {
    heading: copy.contact.heading,
    socialLinks,
    email: {
      label: copy.contact.email,
      href: `mailto:${copy.contact.email}`,
    },
    instagram: {
      label: copy.contact.instagram,
      href: instagramProfile,
    },
    cta: copy.contact.cta,
  },
  copyright: copy.copyright,
  legalLinks: copy.legalLinks,
};
