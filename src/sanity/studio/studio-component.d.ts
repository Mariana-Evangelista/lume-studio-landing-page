declare module "@sanity/astro/studio/studio-component" {
  import type { ComponentType } from "react";

  export const StudioComponent: ComponentType<{
    history?: "browser" | "hash";
    runtimeEnv?: { projectId?: string; dataset?: string };
  }>;
}
