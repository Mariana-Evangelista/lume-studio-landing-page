const button = document.querySelector('[data-testid="menu-button"]');
const menu = document.querySelector('[data-testid="mobile-menu"]');

button?.addEventListener("click", () => {
  const isOpen = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!isOpen));
  if (menu) menu.hidden = isOpen;
});
