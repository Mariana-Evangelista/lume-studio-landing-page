const hero = document.querySelector<HTMLElement>("[data-hero]");
const video = document.querySelector<HTMLVideoElement>("[data-hero-video]");
const control = document.querySelector<HTMLButtonElement>("[data-hero-video-control]");
const controlLabel = document.querySelector<HTMLElement>("[data-hero-video-label]");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const readLabel = (name: "play" | "pause"): string =>
  control?.dataset[name === "play" ? "labelPlay" : "labelPause"] ?? "";

const setPaused = (paused: boolean): void => {
  if (!hero || !control) return;
  hero.dataset.paused = String(paused);
  control.setAttribute("aria-pressed", String(paused));

  if (!controlLabel) return;

  const nextLabel = readLabel(paused ? "play" : "pause");
  if (nextLabel.length === 0) return;

  if (controlLabel) controlLabel.textContent = nextLabel;
  control.setAttribute("aria-label", nextLabel);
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
  motionQuery.addEventListener("change", applyMotionPreference);

  window.addEventListener("load", loadFilm, { once: true });
}

export {};
