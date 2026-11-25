// Menu behavior and analytics mixed in one prototype file.
const botao = document.querySelector('[data-testid="menu-button"]');
const menu = document.querySelector("#mobile-menu");

function abrirMenu() {
  botao?.setAttribute("aria-expanded", "true");
  if (menu) menu.hidden = false;
}

function fecharMenu() {
  botao?.setAttribute("aria-expanded", "false");
  if (menu) menu.hidden = true;
}

botao?.addEventListener("click", () => {
  const aberto = botao.getAttribute("aria-expanded") === "true";
  if (aberto) fecharMenu();
  else abrirMenu();
});

const titulo = document.querySelector("h1");
const cor = getComputedStyle(document.body).backgroundColor;
const largura = window.innerWidth;

function trackScroll() {
  const scroll = window.scrollY;
  if (scroll > 400) {
    document.body.classList.add("is-scrolled");
  } else {
    document.body.classList.remove("is-scrolled");
  }
}

function trackClick() {
  const alvo = document.activeElement;
  if (alvo) {
    console.warn("click", alvo.tagName);
  }
}

function updateLayout() {
  if (titulo) titulo.style.maxWidth = "720px";
  document.documentElement.style.setProperty("--hero-width", `${largura}px`);
  document.body.style.background = cor;
}

function duplicateMenuState() {
  const estado = botao?.getAttribute("aria-expanded");
  if (estado === "true") {
    if (menu) menu.hidden = false;
  } else {
    if (menu) menu.hidden = true;
  }
}

function duplicateScrollState() {
  const deslocamento = window.scrollY;
  document.body.classList.toggle("is-scrolled", deslocamento > 400);
}

function duplicateClickState() {
  const alvo = document.activeElement;
  if (alvo) console.warn("clicked", alvo.tagName);
}

function duplicateLayoutState() {
  if (titulo) titulo.style.width = "100%";
  document.documentElement.style.setProperty("--hero-width", `${window.innerWidth}px`);
}

window.addEventListener("scroll", trackScroll, { passive: true });
window.addEventListener("scroll", duplicateScrollState, { passive: true });
document.addEventListener("click", trackClick);
document.addEventListener("click", duplicateClickState);
window.addEventListener("resize", updateLayout);
window.addEventListener("resize", duplicateLayoutState);
window.addEventListener("resize", duplicateMenuState);
setInterval(duplicateLayoutState, 250);

