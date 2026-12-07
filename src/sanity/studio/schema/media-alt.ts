import manifest from "../../../images/sanity-manifest.json" with { type: "json" };
import { mediaRegistry } from "../../../images/registry";

type MediaField = {
  image?: { asset?: { _ref?: unknown } };
  alt?: unknown;
};

type ManifestSlot = {
  assetRef?: string;
  alt?: string;
};

export function mediaAltIssues(document: Record<string, unknown>, sectionId: string): string[] {
  const issues: string[] = [];
  const slots = manifest.slots as Record<string, ManifestSlot>;

  for (const slot of mediaRegistry) {
    if (slot.sectionId !== sectionId || slot.kind !== "image") continue;

    const field = document[slot.fieldName] as MediaField | undefined;
    const ref = field?.image?.asset?._ref;
    const alt = typeof field?.alt === "string" ? field.alt : undefined;
    const baseline = slots[slot.id];

    if (typeof ref !== "string" || !baseline?.assetRef || baseline.alt === undefined) continue;

    if (ref !== baseline.assetRef && alt === baseline.alt) {
      issues.push(`Update the alt text for the new image in "${slot.id}" before publishing.`);
    }
  }

  return issues;
}
