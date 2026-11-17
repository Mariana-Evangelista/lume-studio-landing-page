import type { ImageMetadata } from "astro";
import classPrivateImage from "../../../../assets/about-us-classes/class-private.jpg";
import classSmallGroupImage from "../../../../assets/about-us-classes/class-small-group.jpg";
import classTrialImage from "../../../../assets/about-us-classes/class-trial.jpg";
import { PRICING_PLAN_ANCHORS } from "../../../../config/pricing";
import type {
  ClassCardContent,
  ClassCardView,
} from "../../../../types/about-classes";

interface ClassCardDetail {
  readonly image: ImageMetadata;
  readonly href: string;
}

/**
 * Keyed by the PageSpec card number rather than array order so the photo and
 * pricing destination stay bound to the class format they describe.
 */
const CLASS_CARD_DETAILS: Readonly<Record<string, ClassCardDetail>> = {
  "01": {
    image: classSmallGroupImage,
    href: `#${PRICING_PLAN_ANCHORS.smallGroup}`,
  },
  "02": {
    image: classPrivateImage,
    href: `#${PRICING_PLAN_ANCHORS.private}`,
  },
  "03": {
    image: classTrialImage,
    href: `#${PRICING_PLAN_ANCHORS.introductoryTrial}`,
  },
};

const toCardId = (number: string): string => `class-card-${number}`;

export const buildClassCards = (
  cards: readonly ClassCardContent[],
): readonly ClassCardView[] =>
  cards.map((card) => {
    const detail = CLASS_CARD_DETAILS[card.number];

    if (!detail) {
      throw new Error(
        `No image or pricing destination is configured for class card "${card.number}".`,
      );
    }

    return {
      ...card,
      id: toCardId(card.number),
      image: detail.image,
      href: detail.href,
    };
  });
