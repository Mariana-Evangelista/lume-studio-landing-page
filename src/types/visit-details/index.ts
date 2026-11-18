import type { VisitMapCopy } from "../page-spec";

/** One opening-hours row: a derived day label paired with its PageSpec time. */
export interface VisitHoursRow {
  readonly label: string;
  readonly value: string;
}

/** Opening hours group rendered by the visit facts column. */
export interface VisitHours {
  readonly label: string;
  readonly rows: readonly VisitHoursRow[];
}

/** Studio address group, including the authored multi-line address. */
export interface VisitStudio {
  readonly label: string;
  readonly address: string;
  readonly note: string;
}

/** Contact value with the destination PageSpec-owned by its display value. */
export interface VisitContact {
  readonly label: string;
  readonly value: string;
  readonly href: string;
}

/** Copy and destinations rendered by the visit details section. */
export interface VisitDetailsContent {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly hours: VisitHours;
  readonly studio: VisitStudio;
  readonly email: VisitContact;
  readonly instagram: VisitContact;
  readonly map: VisitMapCopy;
}

/** Props for the visit facts column. */
export interface VisitFactsProps {
  readonly hours: VisitHours;
  readonly studio: VisitStudio;
  readonly email: VisitContact;
  readonly instagram: VisitContact;
}

/** Props for the inline map schematic. */
export interface VisitMapProps {
  readonly map: VisitMapCopy;
}
