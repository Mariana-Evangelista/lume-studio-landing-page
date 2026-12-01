import type { AboutFirstVisitCopy } from "../../../../static-data/types";

export type FirstVisitStep = {
  readonly number: string;
  readonly title: string;
  readonly body: string;
};

function formatStepNumber(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function resolveFirstVisitSteps(copy: AboutFirstVisitCopy): readonly FirstVisitStep[] {
  return copy.items.map((item, index) => ({
    number: formatStepNumber(index),
    title: item.title,
    body: item.body ?? "",
  }));
}
