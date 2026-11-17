import { useCallback, useEffect, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import type { PricingCarouselProps } from "../../types/pricing";

const BOUNDARY_TOLERANCE_PX = 2;

/**
 * Tablet-only carousel controls.
 *
 * The cards stay Astro-rendered so their copy never lives in a React island;
 * this island owns only the interaction: one card-width steps, boundary
 * disabling, and scroll/resize synchronisation. The track itself is a native
 * scroll-snap region, so touch and keyboard scrolling keep working without JS.
 */
export default function PricingCarousel({
  trackId,
  previousLabel,
  nextLabel,
}: PricingCarouselProps) {
  const trackRef = useRef<HTMLElement | null>(null);
  const [canScrollPrevious, setCanScrollPrevious] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const sync = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    const maxScroll = track.scrollWidth - track.clientWidth;
    setCanScrollPrevious(track.scrollLeft > BOUNDARY_TOLERANCE_PX);
    setCanScrollNext(track.scrollLeft < maxScroll - BOUNDARY_TOLERANCE_PX);
  }, []);

  useEffect(() => {
    const track = document.getElementById(trackId);
    if (!(track instanceof HTMLElement)) return;

    trackRef.current = track;

    // Only the tablet band is horizontally scrollable; keeping the region out
    // of the tab order on stacked and three-column layouts avoids dead stops.
    const syncTabIndex = () => {
      track.tabIndex = getComputedStyle(track).overflowX === "auto" ? 0 : -1;
    };

    const handleResize = () => {
      syncTabIndex();
      sync();
    };

    syncTabIndex();
    sync();

    const observer = new ResizeObserver(handleResize);
    observer.observe(track);
    track.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", handleResize);

    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", sync);
      window.removeEventListener("resize", handleResize);
    };
  }, [sync, trackId]);

  const scrollByCard = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;

    const cards = Array.from(
      track.querySelectorAll<HTMLElement>("[data-pricing-card]"),
    );
    const [firstCard, secondCard] = cards;
    if (!firstCard) return;

    const step = secondCard
      ? secondCard.offsetLeft - firstCard.offsetLeft
      : track.clientWidth;
    if (step <= 0) return;

    const currentIndex = Math.round(track.scrollLeft / step);
    const nextIndex = Math.min(
      Math.max(currentIndex + direction, 0),
      cards.length - 1,
    );
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    track.scrollTo({
      left: nextIndex * step,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  return (
    <div className="mt-10 hidden justify-center gap-3 md:flex lg:hidden">
      <button
        type="button"
        onClick={() => scrollByCard(-1)}
        disabled={!canScrollPrevious}
        aria-label={previousLabel}
        aria-controls={trackId}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:text-foreground"
      >
        <FiChevronLeft aria-hidden="true" className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => scrollByCard(1)}
        disabled={!canScrollNext}
        aria-label={nextLabel}
        aria-controls={trackId}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:text-foreground"
      >
        <FiChevronRight aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
