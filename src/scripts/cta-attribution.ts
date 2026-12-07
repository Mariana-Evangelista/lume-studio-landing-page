const ATTRIBUTION_EVENT = "lume:cta-click";

function isExternalHttp(anchor: HTMLAnchorElement): boolean {
  try {
    const destination = new URL(anchor.href);
    return (
      (destination.protocol === "http:" || destination.protocol === "https:") &&
      destination.origin !== window.location.origin
    );
  } catch {
    return false;
  }
}

function resolveSectionId(anchor: HTMLAnchorElement): string {
  const section = anchor.closest<HTMLElement>("[data-section]");
  return section?.dataset.section ?? "page";
}

function forwardCampaignParameters(anchor: HTMLAnchorElement): void {
  const current = new URLSearchParams(window.location.search);
  if (current.size === 0) return;

  const destination = new URL(anchor.href);
  for (const [key, value] of current) {
    if (!destination.searchParams.has(key)) destination.searchParams.set(key, value);
  }

  anchor.href = destination.href;
}

document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

  const target = event.target;
  if (!(target instanceof Element)) return;

  const anchor = target.closest<HTMLAnchorElement>("a[data-cta][href]");
  if (!anchor) return;

  if (isExternalHttp(anchor)) forwardCampaignParameters(anchor);

  const sectionId = resolveSectionId(anchor);
  anchor.dispatchEvent(
    new CustomEvent(ATTRIBUTION_EVENT, {
      bubbles: true,
      detail: { section: sectionId, href: anchor.href },
    }),
  );
});
