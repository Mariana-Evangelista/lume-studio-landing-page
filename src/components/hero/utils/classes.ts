import type { HeroEntranceStep } from "../../../types/hero";

/**
 * The single hero entrance: content is hidden until the behavior module marks
 * the group ready, then each item fades and lifts into place. Reduced-motion
 * users skip the transition and see the settled state immediately.
 */
export const heroEntranceClass =
  "translate-y-4 opacity-0 transition duration-700 ease-out group-data-[hero-ready=true]:translate-y-0 group-data-[hero-ready=true]:opacity-100 motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none";

export const heroEntranceDelayClass: Record<HeroEntranceStep, string> = {
  eyebrow: "delay-100",
  heading: "delay-200",
  supporting: "delay-300",
  actions: "delay-500",
};
