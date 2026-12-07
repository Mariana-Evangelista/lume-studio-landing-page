export function startPreviewAnchorNavigation(): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

    const target = event.target;
    if (!(target instanceof Element)) return;

    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!anchor) return;

    const id = decodeURIComponent(anchor.hash.slice(1));
    if (!id) return;

    const element = document.getElementById(id);
    if (!element) return;

    event.preventDefault();
    element.scrollIntoView({ block: "start" });
  };

  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
}
