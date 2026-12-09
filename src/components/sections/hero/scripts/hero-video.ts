const hero = document.querySelector<HTMLElement>("[data-hero]");
const video = document.querySelector<HTMLVideoElement>("[data-hero-video]");
const control = document.querySelector<HTMLButtonElement>("[data-hero-video-control]");
const controlLabel = document.querySelector<HTMLElement>("[data-hero-video-label]");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const readText = (name: "play" | "pause"): string =>
  control?.dataset[name === "play" ? "textPlay" : "textPause"] ?? "";

const readAriaLabel = (name: "play" | "pause"): string =>
  control?.dataset[name === "play" ? "labelPlay" : "labelPause"] ?? "";

const setPaused = (paused: boolean): void => {
  if (!hero || !control) return;
  hero.dataset.paused = String(paused);
  control.setAttribute("aria-pressed", String(paused));

  const state = paused ? "play" : "pause";
  const nextText = readText(state);
  if (controlLabel && nextText.length > 0) controlLabel.textContent = nextText;

  const nextLabel = readAriaLabel(state);
  if (nextLabel.length > 0) control.setAttribute("aria-label", nextLabel);
};

const revealFilm = (): void => {
  if (hero) hero.dataset.poster = "hidden";
};

const playFilm = (): void => {
  if (!video) return;
  video
    .play()
    .then(() => setPaused(false))
    .catch(() => setPaused(true));
};

if (hero && video && control) {
  const pauseFilm = (): void => {
    video.pause();
    setPaused(true);
  };

  const applyMotionPreference = (): void => {
    if (motionQuery.matches) {
      video.pause();
      video.currentTime = 0;
      setPaused(true);
      return;
    }

    playFilm();
  };

  const loadFilm = (): void => {
    video.preload = "auto";
    video.load();
  };

  control.addEventListener("click", () => {
    if (video.paused) {
      playFilm();
      return;
    }

    pauseFilm();
  });

  video.addEventListener(
    "loadeddata",
    () => {
      revealFilm();
      applyMotionPreference();
    },
    { once: true },
  );

  video.addEventListener("play", () => setPaused(false));
  video.addEventListener("pause", () => setPaused(true));
  video.addEventListener("error", () => {
    hero.dataset.poster = "visible";
  });
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  const skipFilm = (): boolean =>
    motionQuery.matches ||
    connection?.saveData === true ||
    /^(slow-2g|2g|3g)$/i.test(connection?.effectiveType ?? "");

  const scheduleFilm = (): void => {
    if (skipFilm()) {
      setPaused(true);
      return;
    }

    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(loadFilm, { timeout: 2500 });
      return;
    }

    globalThis.setTimeout(loadFilm, 200);
  };

  motionQuery.addEventListener("change", () => {
    if (skipFilm()) {
      video.pause();
      setPaused(true);
      return;
    }

    if (video.preload === "none") {
      loadFilm();
      return;
    }

    applyMotionPreference();
  });

  window.addEventListener("load", scheduleFilm, { once: true });
}

export {};
