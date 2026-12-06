import { lazy, Suspense, useSyncExternalStore } from "react";

const Studio = lazy(async () => {
  const module = await import("@sanity/astro/studio/studio-component");
  return { default: module.StudioComponent };
});

function subscribe(): () => void {
  return () => {};
}

function getClientSnapshot(): boolean {
  return true;
}

function getServerSnapshot(): boolean {
  return false;
}

export function StudioComponent() {
  const isClient = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  if (!isClient) return null;

  return (
    <Suspense fallback={null}>
      <Studio history="hash" />
    </Suspense>
  );
}
