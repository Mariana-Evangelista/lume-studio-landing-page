import { useEffect } from "react";
import { usePresentationQuery } from "@sanity/visual-editing/react";
import { isValidAlt, mediaRegistry } from "../../images/registry";
import { SECTION_TYPES } from "../sections";
import { previewMediaSrc } from "./media-src";

type MediaDocument = {
  _id: string;
  [key: string]: unknown;
};

export function PreviewLiveMedia() {
  const { data } = usePresentationQuery({
    query: `*[_type in $sectionTypes]`,
    params: { sectionTypes: SECTION_TYPES },
    stega: false,
  });

  useEffect(() => {
    if (!Array.isArray(data)) return;

    const documents = new Map<string, MediaDocument>();
    for (const document of data) {
      if (!document || typeof document !== "object" || !("_id" in document)) continue;
      const id = String((document as MediaDocument)._id).replace(/^drafts\./, "");
      documents.set(id, document as MediaDocument);
    }

    for (const slot of mediaRegistry) {
      const image = document.querySelector<HTMLImageElement>(
        `[data-preview-media-slot="${slot.id}"]`,
      );
      if (!image) continue;

      const section = documents.get(`${slot.pageId}.${slot.sectionId}`);
      const field = section?.[slot.fieldName] as
        { image?: { asset?: { _ref?: unknown } }; alt?: unknown } | undefined;
      const ref = field?.image?.asset?._ref;
      if (typeof ref !== "string" || ref.length === 0) continue;

      const nextSrc = previewMediaSrc(
        slot.id,
        ref,
        typeof section?._rev === "string" ? section._rev : undefined,
      );
      if (image.getAttribute("src") !== nextSrc) image.setAttribute("src", nextSrc);

      if (!slot.decorative && typeof field?.alt === "string" && isValidAlt(slot, field.alt)) {
        image.alt = field.alt;
      }
    }
  }, [data]);

  return null;
}
