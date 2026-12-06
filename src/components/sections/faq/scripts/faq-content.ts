import type { FaqCopy } from "../../../../static-data/types";
import { formatSequenceNumber } from "../../../ui/scripts/copy-format";

export type FaqItem = {
  readonly folio: string;
  readonly question: string;
  readonly answer: string;
  readonly panelId: string;
};

export function resolveFaqItems(copy: FaqCopy): readonly FaqItem[] {
  return copy.faq.map((entry, index) => ({
    folio: formatSequenceNumber(index),
    question: entry.question,
    answer: entry.answer,
    panelId: `faq-panel-${index + 1}`,
  }));
}
