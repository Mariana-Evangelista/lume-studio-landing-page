import { defineArrayMember, defineField } from "sanity";

import pageSpecJson from "../../../page-spec.json";
import type { SectionId, SanityImageSlot } from "../../types/global";
import { SANITY_IMAGE_SLOTS } from "../allowlist";

const SUPPORTING_IMAGE_TYPE = "supportingImage";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Reads the PageSpec alt text for a slot so a new document starts with the
 * shipped description. Sanity still validates a non-empty alt for every image
 * the editor uploads.
 */
const readAltText = (slot: SanityImageSlot): string => {
  const section = pageSpecJson.content.sections.find(
    (candidate) => candidate.id === (slot.sectionId as SectionId),
  );

  let current: unknown = section?.copy;
  for (const segment of slot.altPath.split(".")) {
    if (Array.isArray(current)) {
      current = current[Number(segment)];
    } else if (isRecord(current)) {
      current = current[segment];
    } else {
      return "";
    }
  }

  return typeof current === "string" ? current : "";
};

const slotOptions = SANITY_IMAGE_SLOTS.map((slot) => ({
  title: `${slot.sectionId}: ${slot.description}`,
  value: slot.id,
}));

/**
 * Supporting-image slots are the only images Sanity may replace. Each entry
 * carries its allowlisted slot id, the uploaded image and the required alt
 * text the resolver attaches to the rendered photograph.
 */
export const supportingImagesField = defineField({
  name: "supportingImages",
  title: "Supporting images",
  description:
    "Optional replacements for the shipped studio photography. A slot with no image keeps the PageSpec photograph.",
  type: "array",
  of: [
    defineArrayMember({
      name: SUPPORTING_IMAGE_TYPE,
      title: "Supporting image",
      type: "object",
      fields: [
        defineField({
          name: "slot",
          title: "Image slot",
          type: "string",
          options: {
            list: slotOptions,
            layout: "dropdown",
          },
          validation: (rule) => rule.required(),
        }),
        defineField({
          name: "image",
          title: "Image",
          type: "image",
          options: { hotspot: true },
          validation: (rule) => rule.required(),
        }),
        defineField({
          name: "alt",
          title: "Alternative text",
          description:
            "Describes the photograph for assistive technology. Required whenever an image is supplied.",
          type: "string",
          validation: (rule) => rule.required().min(1),
        }),
      ],
      preview: {
        select: {
          title: "slot",
          subtitle: "alt",
          media: "image",
        },
      },
    }),
  ],
  initialValue: SANITY_IMAGE_SLOTS.map((slot) => ({
    _key: slot.id.replaceAll(".", "-"),
    _type: SUPPORTING_IMAGE_TYPE,
    slot: slot.id,
    alt: readAltText(slot),
  })),
});
