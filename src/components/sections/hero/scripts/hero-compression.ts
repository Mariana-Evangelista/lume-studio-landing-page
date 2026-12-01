const hero = document.querySelector<HTMLElement>("[data-hero]");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

if (hero) {
  let frameRequested = false;

  const updateHeroCompression = (): void => {
    frameRequested = false;

    if (motionQuery.matches) {
      hero.style.removeProperty("--hero-track");
      hero.style.removeProperty("--hero-scale");
      return;
    }

    const progress = Math.min(1, Math.max(0, window.scrollY / 200));
    hero.style.setProperty("--hero-track", `${(-0.035 - 0.015 * progress).toFixed(4)}em`);
    hero.style.setProperty("--hero-scale", (1.04 - 0.04 * progress).toFixed(4));
  };

  const requestUpdate = (): void => {
    if (frameRequested) return;
    frameRequested = true;
    window.requestAnimationFrame(updateHeroCompression);
  };

  window.addEventListener("scroll", requestUpdate, { passive: true });
  motionQuery.addEventListener("change", requestUpdate);
  updateHeroCompression();
}

export {};
