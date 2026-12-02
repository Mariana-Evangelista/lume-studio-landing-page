const OBSERVER_OPTIONS: IntersectionObserverInit = {
  rootMargin: "0% 0% -8% 0%",
  threshold: 0.12,
};

const REVEAL_STAGGER_MS = 70;
const MAX_STAGGER_INDEX = 2;

type RevealOptions = {
  readonly stagger?: boolean;
};

function findSection(sectionId: string): HTMLElement | null {
  const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-section]"));
  return sections.find((section) => section.dataset.section === sectionId) ?? null;
}

function resolveStaggerDelay(target: HTMLElement): number {
  const parent = target.parentElement;
  if (!parent) return 0;

  const peers = Array.from(parent.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && child.hasAttribute("data-reveal"),
  );
  const index = peers.indexOf(target);

  return Math.min(Math.max(index, 0), MAX_STAGGER_INDEX) * REVEAL_STAGGER_MS;
}

function applyStaggerDelay(target: HTMLElement): void {
  target.style.setProperty("--reveal-delay", `${resolveStaggerDelay(target)}ms`);
}

function observeSectionTargets(
  section: HTMLElement,
  selector: string,
  revealedClass: string,
  prepare?: (target: HTMLElement) => void,
): void {
  const targets = Array.from(section.querySelectorAll<HTMLElement>(selector));

  if (targets.length === 0 || !("IntersectionObserver" in window)) return;

  document.documentElement.classList.add("motion");

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;

      entry.target.classList.add(revealedClass);
      observer.unobserve(entry.target);
    }
  }, OBSERVER_OPTIONS);

  for (const target of targets) {
    prepare?.(target);
    observer.observe(target);
  }
}

export function initSectionReveal(sectionId: string, options: RevealOptions = {}): void {
  const section = findSection(sectionId);
  if (!section) return;

  observeSectionTargets(
    section,
    "[data-reveal]",
    "is-revealed",
    options.stagger ? applyStaggerDelay : undefined,
  );
}

export function initSectionDrift(sectionId: string): void {
  const section = findSection(sectionId);
  if (!section) return;

  observeSectionTargets(section, "[data-drift]", "is-drifted");
}
