import type { FaqItemCopy } from "../page-spec";

/** Copy rendered by the FAQ section. */
export interface FaqContent {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly items: readonly FaqItemCopy[];
}

/** Props for the FAQ accordion island. */
export interface FaqAccordionProps {
  readonly items: readonly FaqItemCopy[];
}

/** Props for one independently toggleable disclosure item. */
export interface FaqItemProps {
  readonly item: FaqItemCopy;
  readonly position: number;
}

/** The intro split around the studio email so it can render as a mailto link. */
export interface FaqIntroParts {
  readonly before: string;
  readonly email: string;
  readonly after: string;
}
