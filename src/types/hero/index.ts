/** One hero link whose destination is owned by the PageSpec or site config. */
export interface HeroAction {
  label: string;
  href: string;
}

/** Copy and destinations rendered by the hero slice. */
export interface HeroContent {
  eyebrow: string;
  heading: string;
  supportingText: string;
  primaryAction: HeroAction;
  secondaryAction: HeroAction;
}

/** The headline split into the two display lines used by the prototypes. */
export interface HeroHeadlineLines {
  first: string;
  second: string;
}

/** Ordered entrance steps; each step receives its own transition delay. */
export type HeroEntranceStep = "eyebrow" | "heading" | "supporting" | "actions";
