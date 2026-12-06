type MenuLabels = {
  readonly openMenu: string;
  readonly closeMenu: string;
};

function readMenuLabels(toggle: HTMLElement): MenuLabels {
  return {
    openMenu: toggle.dataset.labelOpen ?? "",
    closeMenu: toggle.dataset.labelClose ?? "",
  };
}

function initMobileMenu(): void {
  const header = document.querySelector<HTMLElement>("[data-header]");
  const toggle = document.querySelector<HTMLButtonElement>("[data-menu-toggle]");
  const panel = document.querySelector<HTMLElement>("[data-mobile-panel]");

  if (!header || !toggle || !panel) return;

  const labels = readMenuLabels(toggle);

  const setMenu = (open: boolean, returnFocus: boolean): void => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? labels.closeMenu : labels.openMenu);
    panel.hidden = !open;
    header.dataset.open = String(open);

    if (open) {
      panel.querySelector<HTMLElement>("a")?.focus();
      return;
    }

    if (returnFocus) toggle.focus();
  };

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setMenu(toggle.getAttribute("aria-expanded") !== "true", false);
  });

  panel.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a")) setMenu(false, false);
  });

  document.addEventListener("click", (event) => {
    if (toggle.getAttribute("aria-expanded") !== "true") return;
    if (header.contains(event.target as Node)) return;
    setMenu(false, false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (toggle.getAttribute("aria-expanded") !== "true") return;
    setMenu(false, true);
  });

  const wideViewport = window.matchMedia("(min-width: 64rem)");

  wideViewport.addEventListener("change", (event) => {
    if (!event.matches) return;
    if (toggle.getAttribute("aria-expanded") !== "true") return;
    setMenu(false, false);
  });
}

initMobileMenu();
