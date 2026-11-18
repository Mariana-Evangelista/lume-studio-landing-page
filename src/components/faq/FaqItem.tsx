import { useState } from "react";
import { FiMinus, FiPlus } from "react-icons/fi";
import type { FaqItemProps } from "../../types/faq";

/**
 * One disclosure item.
 *
 * State is local so every item opens and closes on its own, matching native
 * disclosure behaviour. The grid row transition animates the answer height
 * without measuring it, and the global reduced-motion rule suppresses the
 * motion for people who ask for it.
 */
export default function FaqItem({ item, position }: FaqItemProps) {
  const [isOpen, setIsOpen] = useState(false);

  const triggerId = `faq-trigger-${position}`;
  const panelId = `faq-panel-${position}`;

  return (
    <li className="border-b border-border" data-accordion-item={position}>
      <h3>
        <button
          type="button"
          id={triggerId}
          aria-expanded={isOpen}
          aria-controls={panelId}
          data-accordion-trigger
          onClick={() => setIsOpen((open) => !open)}
          className="group flex w-full items-center justify-between gap-6 py-5 text-left text-base font-medium text-foreground transition-colors hover:text-primary"
        >
          <span className="min-w-0">{item.question}</span>

          <span
            aria-hidden="true"
            className="relative flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground transition-colors group-hover:text-primary"
          >
            <FiPlus
              strokeWidth={1}
              className={`absolute h-5 w-5 transition-all duration-300 ease-out motion-reduce:transition-none ${
                isOpen ? "rotate-90 opacity-0" : "rotate-0 opacity-100"
              }`}
            />
            <FiMinus
              strokeWidth={1}
              className={`absolute h-5 w-5 transition-all duration-300 ease-out motion-reduce:transition-none ${
                isOpen ? "rotate-0 opacity-100" : "-rotate-90 opacity-0"
              }`}
            />
          </span>
        </button>
      </h3>

      <div
        data-accordion-panel-wrapper
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
          isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div
            id={panelId}
            role="region"
            aria-labelledby={triggerId}
            aria-hidden={!isOpen}
            inert={!isOpen}
            data-accordion-panel
            className={`max-w-2xl pb-6 text-base leading-relaxed text-muted-foreground transition-opacity duration-300 motion-reduce:transition-none ${
              isOpen ? "opacity-100" : "opacity-0"
            }`}
          >
            <p>{item.answer}</p>
          </div>
        </div>
      </div>
    </li>
  );
}
