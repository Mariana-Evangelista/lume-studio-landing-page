import { useEffect } from "react";
import { VisualEditingComponent } from "@sanity/astro/visual-editing/component";
import { startPreviewLiveReveal } from "./live-reveal";
import {
  resolvePreviewPerspective,
  writePreviewPerspectiveCookie,
  type PreviewPerspective,
} from "./perspective";

type PreviewVisualEditingProps = {
  perspective: PreviewPerspective;
};

export function PreviewVisualEditing({ perspective }: PreviewVisualEditingProps) {
  useEffect(() => startPreviewLiveReveal(), []);

  const handlePerspectiveChange = (next: unknown) => {
    const resolved = resolvePreviewPerspective(next);
    if (resolved === perspective) return;
    writePreviewPerspectiveCookie(resolved);
    window.location.reload();
  };

  return (
    <VisualEditingComponent
      {...{
        experimental_refreshStrategy: "in-place" as const,
        onPerspectiveChange: handlePerspectiveChange,
      }}
    />
  );
}
