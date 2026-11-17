import type {
  AboutTestimonialsCopy,
  TestimonialQuoteCopy,
} from "../page-spec";

/** Copy rendered by the about testimonials section. */
export type AboutTestimonialsContent = AboutTestimonialsCopy;

/** Props for the dominant lead quote. */
export interface LeadQuoteProps {
  readonly quote: TestimonialQuoteCopy;
}

/** Props for one secondary testimonial card. */
export interface TestimonialCardProps {
  readonly quote: TestimonialQuoteCopy;
}
