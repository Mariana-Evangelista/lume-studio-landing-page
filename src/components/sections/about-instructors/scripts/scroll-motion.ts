function initAboutInstructorsScrollMotion(): void {
  const section = document.querySelector<HTMLElement>('[data-section="about-instructors"]');

  if (!section) return;

  const revealTargets = Array.from(section.querySelectorAll<HTMLElement>("[data-reveal]"));
  const driftTargets = Array.from(section.querySelectorAll<HTMLElement>("[data-drift]"));
  const motionTargets = [
    ...revealTargets,
    ...driftTargets.filter((target) => !target.hasAttribute("data-reveal")),
  ];

  if (motionTargets.length === 0 || !("IntersectionObserver" in window)) return;

  document.documentElement.classList.add("motion");

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;

        if (entry.target.hasAttribute("data-reveal")) {
          entry.target.classList.add("is-revealed");
        }

        if (entry.target.hasAttribute("data-drift")) {
          entry.target.classList.add("is-drifted");
        }

        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0% 0% -8% 0%", threshold: 0.12 },
  );

  for (const target of motionTargets) {
    observer.observe(target);
  }
}

initAboutInstructorsScrollMotion();
