import type { AboutFirstVisitCopy } from "../../../../static-data/types";
import { formatSequenceNumber } from "../../../ui/scripts/copy-format";

export type FirstVisitStep = {
  readonly number: string;
  readonly title: string;
  readonly body: string;
};

export function resolveFirstVisitSteps(copy: AboutFirstVisitCopy): readonly FirstVisitStep[] {
  return copy.items.map((item, index) => ({
    number: formatSequenceNumber(index),
    title: item.title,
    body: item.body ?? "",
  }));
}
