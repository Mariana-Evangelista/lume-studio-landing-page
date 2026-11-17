/** Copy and media metadata rendered by the about introduction section. */
export interface AboutIntroductionContent {
  eyebrow: string;
  heading: string;
  subheading: string;
  lead: string;
  body: readonly string[];
  imageAlt: string;
}

/** Props for the section's studio photograph. */
export interface AboutIntroductionMediaProps {
  alt: string;
}
