/** Copy for one step of the first-visit sequence, resolved from the PageSpec. */
export interface FirstVisitStep {
  readonly number: string;
  readonly title: string;
  readonly description: string;
}

/** Copy rendered by the about first visit section. */
export interface AboutFirstVisitContent {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly steps: readonly FirstVisitStep[];
}

/** Props for a single first-visit step. */
export interface FirstVisitStepProps {
  readonly step: FirstVisitStep;
}
