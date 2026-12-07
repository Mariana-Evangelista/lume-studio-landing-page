const REVEAL_SELECTOR = "[data-reveal]";
const DRIFT_SELECTOR = "[data-drift]";

function revealAddedNode(node: Element): void {
  if (node.matches(REVEAL_SELECTOR)) node.classList.add("is-revealed");
  if (node.matches(DRIFT_SELECTOR)) node.classList.add("is-drifted");

  for (const target of node.querySelectorAll(REVEAL_SELECTOR)) {
    target.classList.add("is-revealed");
  }
  for (const target of node.querySelectorAll(DRIFT_SELECTOR)) {
    target.classList.add("is-drifted");
  }
}

export function startPreviewLiveReveal(): () => void {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) revealAddedNode(node);
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
