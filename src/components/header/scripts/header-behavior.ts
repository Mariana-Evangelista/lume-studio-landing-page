const SCROLL_THRESHOLD_PX = 8;
const SCROLLED_CLASS = "shadow-sm";
const HOVER_CLOSE_DELAY_MS = 150;
const DESKTOP_QUERY = "(min-width: 64rem)";

const initHeaderScroll = (): void => {
  const header = document.querySelector<HTMLElement>("[data-header]");
  if (!header) return;

  let frame = 0;

  const render = (): void => {
    frame = 0;
    const scrolled = window.scrollY > SCROLL_THRESHOLD_PX;
    header.classList.toggle(SCROLLED_CLASS, scrolled);
    header.dataset.scrolled = scrolled ? "true" : "false";
  };

  const schedule = (): void => {
    if (frame !== 0) return;
    frame = window.requestAnimationFrame(render);
  };

  window.addEventListener("scroll", schedule, { passive: true });
  render();
};

const initAboutDropdown = (): void => {
  const dropdown = document.querySelector<HTMLElement>("[data-about-dropdown]");
  if (!dropdown) return;

  const toggle = dropdown.querySelector<HTMLButtonElement>(
    "[data-about-toggle]",
  );
  const panel = dropdown.querySelector<HTMLElement>("[data-about-panel]");
  if (!toggle || !panel) return;

  let closeTimer: number | undefined;
  /**
   * Hover opens the menu for pointer users, so the first click after hovering
   * pins it instead of toggling it shut under the pointer.
   */
  let pinned = false;
  /** Pointer focus must not pre-open the menu, or the click that follows closes it. */
  let pointerFocus = false;

  const links = (): HTMLAnchorElement[] =>
    Array.from(panel.querySelectorAll<HTMLAnchorElement>("a[href]"));

  const isOpen = (): boolean =>
    toggle.getAttribute("aria-expanded") === "true";

  const clearCloseTimer = (): void => {
    if (closeTimer === undefined) return;
    window.clearTimeout(closeTimer);
    closeTimer = undefined;
  };

  const open = (focusTarget?: "first" | "last", pin = false): void => {
    clearCloseTimer();
    if (pin) pinned = true;
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    dropdown.dataset.open = "true";

    if (!focusTarget) return;
    const items = links();
    const target = focusTarget === "first" ? items.at(0) : items.at(-1);
    target?.focus();
  };

  const close = (restoreFocus = false): void => {
    clearCloseTimer();
    pinned = false;
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    dropdown.dataset.open = "false";
    if (restoreFocus) toggle.focus();
  };

  toggle.addEventListener("click", () => {
    if (!isOpen()) {
      open(undefined, true);
      return;
    }

    if (!pinned) {
      pinned = true;
      return;
    }

    close();
  });

  dropdown.addEventListener("pointerdown", () => {
    pointerFocus = true;
  });

  window.addEventListener(
    "pointerup",
    () => {
      window.setTimeout(() => {
        pointerFocus = false;
      }, 0);
    },
    true,
  );

  dropdown.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") return;
    open();
  });

  dropdown.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    clearCloseTimer();
    closeTimer = window.setTimeout(() => {
      if (pinned || dropdown.contains(document.activeElement)) return;
      close();
    }, HOVER_CLOSE_DELAY_MS);
  });

  dropdown.addEventListener("focusin", () => {
    if (pointerFocus) return;
    open(undefined, true);
  });

  dropdown.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (next instanceof Node && dropdown.contains(next)) return;
    close();
  });

  document.addEventListener("pointerdown", (event) => {
    if (!isOpen()) return;
    const target = event.target;
    if (target instanceof Node && dropdown.contains(target)) return;
    close();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpen()) return;
    event.preventDefault();
    close(true);
  });

  dropdown.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    const direction = event.key === "ArrowDown" ? 1 : -1;

    if (event.target === toggle) {
      event.preventDefault();
      open(direction === 1 ? "first" : "last", true);
      return;
    }

    if (!isOpen()) return;

    const items = links();
    if (items.length === 0) return;

    event.preventDefault();
    const currentIndex = items.findIndex(
      (item) => item === document.activeElement,
    );
    const nextIndex =
      currentIndex === -1
        ? 0
        : (currentIndex + direction + items.length) % items.length;
    items[nextIndex]?.focus();
  });

  panel.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("a[href]")) close();
  });
};

const initMobileMenu = (): void => {
  const toggle = document.querySelector<HTMLButtonElement>("[data-mobile-toggle]");
  const panel = document.querySelector<HTMLElement>("[data-mobile-panel]");
  if (!toggle || !panel) return;

  let menuOpen = false;

  const focusableElements = (): HTMLElement[] =>
    [
      toggle,
      ...Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ),
    ].filter((element) => element.getClientRects().length > 0);

  const setOpen = (nextOpen: boolean, restoreFocus = false): void => {
    if (menuOpen === nextOpen) return;

    menuOpen = nextOpen;
    toggle.setAttribute("aria-expanded", String(menuOpen));
    panel.hidden = !menuOpen;
    document.documentElement.classList.toggle("overflow-hidden", menuOpen);

    if (menuOpen) {
      panel.scrollTop = 0;
      panel.querySelector<HTMLElement>("a[href]")?.focus();
      return;
    }

    if (restoreFocus) toggle.focus();
  };

  toggle.addEventListener("click", () => {
    setOpen(!menuOpen);
  });

  panel.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("a[href]")) {
      setOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (!menuOpen) return;

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false, true);
      return;
    }

    if (event.key !== "Tab") return;

    const items = focusableElements();
    const first = items.at(0);
    const last = items.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return;
    }

    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const desktop = window.matchMedia(DESKTOP_QUERY);
  desktop.addEventListener("change", (event) => {
    if (event.matches) setOpen(false);
  });
};

initHeaderScroll();
initAboutDropdown();
initMobileMenu();
