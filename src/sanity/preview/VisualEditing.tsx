import { useEffect } from "react";
import { VisualEditingComponent } from "@sanity/astro/visual-editing/component";
import { startPreviewLiveReveal } from "./live-reveal";

export function PreviewVisualEditing() {
  useEffect(() => startPreviewLiveReveal(), []);

  return <VisualEditingComponent experimental_refreshStrategy="in-place" />;
}
