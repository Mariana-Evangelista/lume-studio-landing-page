export type QueryClient = {
  fetch: (query: string, params?: Record<string, unknown>) => Promise<unknown>;
  withConfig?: (config: { perspective: "previewDrafts" }) => {
    fetch: (query: string, params?: Record<string, unknown>) => Promise<unknown>;
  };
};
