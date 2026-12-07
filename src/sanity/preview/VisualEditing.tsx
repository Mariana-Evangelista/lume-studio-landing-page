import { useEffect } from "react";
import { VisualEditingComponent } from "@sanity/astro/visual-editing/component";
import { startPreviewAnchorNavigation } from "./anchor-navigation";
import { createPreviewHistoryAdapter } from "./history";
import { PreviewLiveMedia } from "./live-media";
import { PreviewDraftWatch } from "./draft-watch";
import { PreviewPublishedRefresh } from "./published-refresh";
import { startPreviewLiveReveal } from "./live-reveal";
import {
  resolvePreviewPerspective,
  writePreviewPerspectiveCookie,
  type PreviewPerspective,
} from "./perspective";

type PreviewVisualEditingProps = {
  perspective: PreviewPerspective;
};

const previewHistory = createPreviewHistoryAdapter();

export function PreviewVisualEditing({ perspective }: PreviewVisualEditingProps) {
  useEffect(() => {
    const stopReveal = startPreviewLiveReveal();
    const stopAnchors = startPreviewAnchorNavigation();

    return () => {
      stopReveal();
      stopAnchors();
    };
  }, []);

  const handlePerspectiveChange = (next: unknown) => {
    const resolved = resolvePreviewPerspective(next);
    if (resolved === perspective) return;
    writePreviewPerspectiveCookie(resolved);
    window.location.reload();
  };

  return (
    <>
      <VisualEditingComponent
        {...{
          history: previewHistory,
          experimental_refreshStrategy: "in-place" as const,
          onPerspectiveChange: handlePerspectiveChange,
        }}
      />
      <PreviewLiveMedia />
      <PreviewPublishedRefresh />
      <PreviewDraftWatch />
    </>
  );
}
