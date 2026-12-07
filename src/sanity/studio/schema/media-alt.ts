import manifest from "../../../images/sanity-manifest.json" with { type: "json" };

type MediaField = {
  image?: { asset?: { _ref?: unknown } };
  alt?: unknown;
};

type ManifestSlot = {
  assetRef?: string;
  alt?: string;
};

export function mediaAltIssue(field: MediaField | undefined, slotId: string): string | undefined {
  const ref = field?.image?.asset?._ref;
  const alt = typeof field?.alt === "string" ? field.alt : undefined;
  const baseline = (manifest.slots as Record<string, ManifestSlot>)[slotId];

  if (typeof ref !== "string" || !baseline?.assetRef || baseline.alt === undefined) {
    return undefined;
  }

  if (ref !== baseline.assetRef && alt === baseline.alt) {
    return "Update the alt text for the new image before publishing.";
  }

  return undefined;
}
