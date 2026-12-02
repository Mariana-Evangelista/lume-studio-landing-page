import type { AboutTestimonialsCopy } from "../../../../static-data/types";

export type TestimonialEntry = {
  readonly quote: string;
  readonly speaker: string;
  readonly detail: string;
};

function resolveDetail(name: string, texts: readonly string[]): string {
  return (
    texts
      .map((value) => value.trim())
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
    const name = testimonial.name.trim();
    const detail = resolveDetail(name, copy.texts);

    return {
      quote: testimonial.quote,
      speaker: resolveSpeaker(name, detail),
      detail,
    };
  });
}
