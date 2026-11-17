import { defineType } from "sanity";

import {
  SITE_CONTENT_DOCUMENT_TYPE,
} from "../queries";
import { sectionCopyFields, siteCopyInitialValue } from "./sectionCopy";
import { supportingImagesField } from "./supportingImage";

/**
 * The single editorial document.
 *
 * Every field is generated from `SANITY_ALLOWLIST`, so the Studio can edit
 * visible copy and allowlisted supporting images only. There is deliberately
 * no field for page creation, section order, routes, SEO, layouts or link
 * destinations, and the fixed document id keeps the site reading one document.
 */
export const siteCopyType = defineType({
  name: SITE_CONTENT_DOCUMENT_TYPE,
  title: "Site copy",
  type: "document",
  fields: [...sectionCopyFields, supportingImagesField],
  initialValue: siteCopyInitialValue,
  preview: {
    select: {
      title: "header.brand",
      subtitle: "hero.mainText",
    },
  },
});

export const schemaTypes = [siteCopyType];
