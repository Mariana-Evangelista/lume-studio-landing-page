import { useEffect, useRef } from "react";
import type { FaqAccordionProps } from "../../types/faq";
import FaqItem from "./FaqItem";

/**
 * FAQ accordion island.
 *
 * The list keeps native semantics: each question is a real button inside a
 * heading and owns its own open state, so Tab, Enter and Space behave exactly
 * as they do for a disclosure widget.
 */
export default function FaqAccordion({ items }: FaqAccordionProps) {
  const listRef = useRef<HTMLUListElement>(null);

  // Progressive-enhancement marker: interactions are only meaningful after
  // hydration, so tests and assistive tooling can wait for this attribute.
  useEffect(() => {
    listRef.current?.setAttribute("data-hydrated", "true");
  }, []);

  return (
    <ul
      ref={listRef}
      data-faq-accordion
      className="mt-12 list-none border-t border-border"
    >
      {items.map((item, index) => (
        <FaqItem key={item.question} item={item} position={index + 1} />
      ))}
    </ul>
  );
}
