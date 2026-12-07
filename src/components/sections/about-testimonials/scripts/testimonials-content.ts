import { vercelStegaSplit } from "@vercel/stega";
import type { AboutTestimonialsCopy } from "../../../../static-data/types";

export type TestimonialEntry = {
  readonly quote: string;
  readonly speaker: string;
  readonly detail: string;
};

function resolveDetail(name: string, texts: readonly string[]): string {
  return (
    texts
      .map((value) => vercelStegaSplit(value).cleaned.trim())
      .filter((value) => value.length > 0 && value !== name && name.endsWith(value))
      .sort((left, right) => right.length - left.length)[0] ?? ""
  );
}

function resolveSpeaker(name: string, detail: string): string {
  if (detail.length === 0) return name;
  return name.slice(0, name.length - detail.length).trim();
}

export function resolveTestimonials(copy: AboutTestimonialsCopy): readonly TestimonialEntry[] {
  return copy.testimonials.map((testimonial) => {
    const { cleaned, encoded } = vercelStegaSplit(testimonial.name);
    const name = cleaned.trim();
    const detail = resolveDetail(name, copy.texts);
    const speaker = resolveSpeaker(name, detail);

    return {
      quote: testimonial.quote,
      speaker: `${speaker}${encoded}`,
      detail,
    };
  });
}
