const REVEAL_SELECTOR = "[data-reveal]";
const DRIFT_SELECTOR = "[data-drift]";
const REVEAL_CLASS = "is-revealed";
const DRIFT_CLASS = "is-drifted";

function revealTarget(target: Element): void {
  if (target.matches(REVEAL_SELECTOR) && !target.classList.contains(REVEAL_CLASS)) {
    target.classList.add(REVEAL_CLASS);
  }
  if (target.matches(DRIFT_SELECTOR) && !target.classList.contains(DRIFT_CLASS)) {
    target.classList.add(DRIFT_CLASS);
  }
}

function revealAddedNode(node: Element): void {
  revealTarget(node);

  for (const target of node.querySelectorAll(REVEAL_SELECTOR)) {
    revealTarget(target);
  }
  for (const target of node.querySelectorAll(DRIFT_SELECTOR)) {
    revealTarget(target);
  }
}

export function startPreviewLiveReveal(): () => void {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") {
        if (record.attributeName === "class" && record.target instanceof Element) {
          revealTarget(record.target);
        }
        continue;
      }

      for (const node of record.addedNodes) {
        if (node instanceof Element) revealAddedNode(node);
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}
