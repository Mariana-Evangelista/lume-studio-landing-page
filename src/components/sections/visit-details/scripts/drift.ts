function initVisitDetailsDrift(): void {
  const section = document.querySelector<HTMLElement>('[data-section="visit-details"]');

  if (!section) return;

  const driftTargets = Array.from(section.querySelectorAll<HTMLElement>("[data-drift]"));

  if (driftTargets.length === 0 || !("IntersectionObserver" in window)) return;

  document.documentElement.classList.add("motion");

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;

        entry.target.classList.add("is-drifted");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0% 0% -8% 0%", threshold: 0.12 },
  );

  for (const target of driftTargets) {
    observer.observe(target);
  }
}

initVisitDetailsDrift();
