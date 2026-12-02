import { lazy, Suspense } from "react";

const Studio = lazy(async () => {
  const module = await import("@sanity/astro/studio/studio-component");
  return { default: module.StudioComponent };
});

export function StudioComponent() {
  return (
    <Suspense fallback={null}>
      <Studio history="hash" />
    </Suspense>
  );
}
