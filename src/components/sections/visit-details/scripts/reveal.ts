const VISIT_DETAILS_REVEAL_STAGGER_MS = 70;
const VISIT_DETAILS_MAX_STAGGER_INDEX = 2;

function resolveVisitDetailsRevealDelay(target: HTMLElement): number {
  const parent = target.parentElement;
  if (!parent) return 0;

  const peers = Array.from(parent.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && child.hasAttribute("data-reveal"),
  );
  const index = peers.indexOf(target);

  return (
    Math.min(Math.max(index, 0), VISIT_DETAILS_MAX_STAGGER_INDEX) * VISIT_DETAILS_REVEAL_STAGGER_MS
  );
}

function initVisitDetailsReveal(): void {
  const section = document.querySelector<HTMLElement>('[data-section="visit-details"]');

  if (!section) return;

  const revealTargets = Array.from(section.querySelectorAll<HTMLElement>("[data-reveal]"));

  if (revealTargets.length === 0 || !("IntersectionObserver" in window)) return;

  document.documentElement.classList.add("motion");

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;

        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0% 0% -8% 0%", threshold: 0.12 },
  );

  for (const target of revealTargets) {
    target.style.setProperty("--reveal-delay", `${resolveVisitDetailsRevealDelay(target)}ms`);
    observer.observe(target);
  }
}

initVisitDetailsReveal();
