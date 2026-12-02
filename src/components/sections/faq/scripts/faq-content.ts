import type { FaqCopy } from "../../../../static-data/types";

export type FaqItem = {
  readonly folio: string;
  readonly question: string;
  readonly answer: string;
  readonly panelId: string;
};

export function resolveFaqItems(copy: FaqCopy): readonly FaqItem[] {
  return copy.faq.map((entry, index) => ({
    folio: String(index + 1).padStart(2, "0"),
    question: entry.question,
    answer: entry.answer,
    panelId: `faq-panel-${index + 1}`,
  }));
}
