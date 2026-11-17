const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const motionPreference = window.matchMedia(REDUCED_MOTION_QUERY);

const initEntrance = (): void => {
  const content = document.querySelector<HTMLElement>("[data-hero-content]");
  if (!content) return;

  const markReady = (): void => {
    content.dataset.heroReady = "true";
  };

  if (motionPreference.matches) {
    markReady();
    return;
  }

  // Two frames let the hidden initial state paint before the transition starts.
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(markReady);
  });
};

/**
 * The video is decorative. Reduced-motion visitors get the static poster and
 * no autoplay, and the preference is re-applied if it changes at runtime.
 */
const initVideo = (): void => {
  const video = document.querySelector<HTMLVideoElement>("[data-hero-video]");
  if (!video) return;

  const sourceUrl = video.getAttribute("src");

  const showPoster = (): void => {
    video.pause();
    video.autoplay = false;
    video.removeAttribute("autoplay");
    video.removeAttribute("src");
    video.load();
  };

  const playVideo = (): void => {
    if (!sourceUrl) return;

    const needsSource = video.getAttribute("src") !== sourceUrl;

    if (needsSource) {
      video.setAttribute("src", sourceUrl);
      video.load();
    }

    video.autoplay = true;
    video.setAttribute("autoplay", "");
    void video.play().catch(() => {
      // A blocked autoplay keeps the poster visible, which is still a valid hero.
    });
  };

  const sync = (): void => {
    if (motionPreference.matches) {
      showPoster();
      return;
    }

    playVideo();
  };

  sync();
  motionPreference.addEventListener("change", sync);
};

initEntrance();
initVideo();
