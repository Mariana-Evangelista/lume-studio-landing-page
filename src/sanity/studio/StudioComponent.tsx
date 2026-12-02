import { lazy, Suspense, useEffect, useState } from "react";

const Studio = lazy(async () => {
  const module = await import("@sanity/astro/studio/studio-component");
  return { default: module.StudioComponent };
});

export function StudioComponent() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <Suspense fallback={null}>
      <Studio history="hash" />
    </Suspense>
  );
}
