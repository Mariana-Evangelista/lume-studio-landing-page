function initAboutFirstVisitScrollMotion(): void {
  const section = document.querySelector<HTMLElement>('[data-section="about-first-visit"]');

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
    observer.observe(target);
  }
}

initAboutFirstVisitScrollMotion();
