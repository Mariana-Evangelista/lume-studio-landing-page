import type {
  HistoryAdapter,
  HistoryAdapterNavigate,
  HistoryUpdate,
} from "@sanity/visual-editing/react";

export function previewHistoryUrl(location: { pathname: string; search: string }): string {
  return `${location.pathname}${location.search}`;
}

export function createPreviewHistoryAdapter(): HistoryAdapter {
  let navigate: HistoryAdapterNavigate | undefined;
  let lastUrl = "";

  const current = () => previewHistoryUrl(window.location);

  const publish = (url: string, force = false) => {
    if (!navigate) return;
    if (!force && url === lastUrl) return;
    lastUrl = url;
    navigate({ type: "push", title: document.title, url });
  };

  return {
    subscribe: (nextNavigate) => {
      navigate = nextNavigate;
      publish(current(), true);

      const onPopState = () => publish(current());
      window.addEventListener("popstate", onPopState);

      return () => {
        navigate = undefined;
        window.removeEventListener("popstate", onPopState);
      };
    },
    update: (update: HistoryUpdate) => {
      if (update.type === "pop") {
        window.history.back();
        return;
      }

      const next = new URL(update.url, window.location.href);
      const nextUrl = previewHistoryUrl(next);

      if (nextUrl === current()) return;

      if (update.type === "push") window.location.assign(nextUrl);
      else window.location.replace(nextUrl);
    },
  };
}
