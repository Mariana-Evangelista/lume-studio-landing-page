const header = document.querySelector<HTMLElement>("[data-header]");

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
}
