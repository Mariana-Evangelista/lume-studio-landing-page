import { createDataAttribute } from "@sanity/visual-editing";
import { mediaRegistry } from "../../images/registry";
import { indexPageCopy } from "../../static-data";
import { SANITY_DATASET, SANITY_PROJECT_ID } from "../config";
import { sectionDocumentId, sectionTypeName } from "../sections";
import type { PreviewDataAttributes } from "./data-attributes";

function attribute(pageId: string, sectionId: string, path: string): string {
  return createDataAttribute({
    projectId: SANITY_PROJECT_ID,
    dataset: SANITY_DATASET,
    id: sectionDocumentId(pageId, sectionId),
    type: sectionTypeName(pageId, sectionId),
    path,
  }).toString();
}

export function buildPreviewDataAttributes(pageId = "index"): PreviewDataAttributes {
  const sections: Record<string, { cta?: string; links?: readonly string[] }> = {};

  for (const sectionId of ["header", "hero", "visitDetails", "footer"]) {
    sections[sectionId] = { cta: attribute(pageId, sectionId, "cta.href") };
  }

  sections.pricing = {
    cta: attribute(pageId, "pricing", "cta.href"),
    links: indexPageCopy.pricing.links.map((_, index) =>
      attribute(pageId, "pricing", `links[${index}].href`),
    ),
  };

  const media: Record<string, string> = {};
  for (const slot of mediaRegistry) {
    media[slot.id] = attribute(slot.pageId, slot.sectionId, `${slot.fieldName}.image`);
  }

  return { sections, media };
}
