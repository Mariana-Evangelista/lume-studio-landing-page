import { defineArrayMember, defineField } from "sanity";

import { SANITY_IMAGE_SLOTS } from "../allowlist";

const SUPPORTING_IMAGE_TYPE = "supportingImage";

const slotOptions = SANITY_IMAGE_SLOTS.map((slot) => ({
  title: `${slot.sectionId}: ${slot.description}`,
  value: slot.id,
}));

/**
 * Supporting-image slots are the only images Sanity may replace. Each entry
 * carries its allowlisted slot id, the uploaded image and the required alt
 * text the resolver attaches to the rendered photograph.
 *
 * The field starts empty on purpose: a slot only becomes an override once an
 * editor uploads a replacement. An empty array keeps every PageSpec
 * photograph and its shipped alt, and requiring an image per entry would make
 * a freshly seeded document impossible to publish.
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
});
