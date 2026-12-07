export type QueryClient = {
  fetch: (query: string, params?: Record<string, unknown>) => Promise<unknown>;
  withConfig?: (config: { perspective: "drafts" }) => {
    fetch: (query: string, params?: Record<string, unknown>) => Promise<unknown>;
  };
};
