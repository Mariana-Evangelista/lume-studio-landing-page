const dropdown = document.querySelector<HTMLElement>("[data-about-dropdown]");
const toggle = dropdown?.querySelector<HTMLButtonElement>("[data-about-toggle]");
const panel = dropdown?.querySelector<HTMLElement>("[data-about-panel]");

if (dropdown && toggle && panel) {
  const setOpen = (open: boolean, focusFirstLink: boolean): void => {
    toggle.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;

    if (open && focusFirstLink) {
      panel.querySelector<HTMLElement>("a")?.focus();
    }
  };

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setOpen(toggle.getAttribute("aria-expanded") !== "true", false);
  });

  toggle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    setOpen(true, true);
  });

  dropdown.addEventListener("focusout", () => {
    window.setTimeout(() => {
      if (!dropdown.contains(document.activeElement)) setOpen(false, false);
    }, 0);
  });

  panel.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a")) setOpen(false, false);
  });

  document.addEventListener("click", (event) => {
    if (dropdown.contains(event.target as Node)) return;
    setOpen(false, false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (toggle.getAttribute("aria-expanded") !== "true") return;
    setOpen(false, false);
    toggle.focus();
  });
}
