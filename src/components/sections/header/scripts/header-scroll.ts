const header = document.querySelector<HTMLElement>("[data-header]");
const hero = document.querySelector<HTMLElement>("[data-hero]");

if (header) {
  let frameRequested = false;

  const updateHeaderState = (): void => {
    header.dataset.scrolled = String(window.scrollY > 120);
    frameRequested = false;
  };

  window.addEventListener(
    "scroll",
    () => {
      if (frameRequested) return;
      frameRequested = true;
      window.requestAnimationFrame(updateHeaderState);
    },
    { passive: true },
  );

  updateHeaderState();

  if (hero && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      header.dataset.heroVisible = String(entries.some((entry) => entry.isIntersecting));
    });

    observer.observe(hero);
  }
}
