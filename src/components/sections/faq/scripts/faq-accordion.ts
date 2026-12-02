function initFaqAccordion(): void {
  const section = document.querySelector<HTMLElement>('[data-section="faq"]');

  if (!section) return;

  const rows = Array.from(section.querySelectorAll<HTMLElement>("[data-faq-row]"));

  if (rows.length === 0) return;

  const setRowOpen = (row: HTMLElement, open: boolean): void => {
    const button = row.querySelector<HTMLButtonElement>("[data-faq-btn]");
    const panel = row.querySelector<HTMLElement>("[data-faq-panel]");

    if (!button || !panel) return;

    row.dataset.open = open ? "true" : "false";
    button.setAttribute("aria-expanded", String(open));
    panel.setAttribute("aria-hidden", String(!open));

    if (open) {
      panel.removeAttribute("inert");
    } else {
      panel.setAttribute("inert", "");
    }
  };

  for (const row of rows) {
    const button = row.querySelector<HTMLButtonElement>("[data-faq-btn]");

    if (!button) continue;

    setRowOpen(row, button.getAttribute("aria-expanded") === "true");

    button.addEventListener("click", () => {
      const willOpen = button.getAttribute("aria-expanded") !== "true";

      for (const other of rows) {
        setRowOpen(other, willOpen && other === row);
      }
    });
  }
}

initFaqAccordion();
