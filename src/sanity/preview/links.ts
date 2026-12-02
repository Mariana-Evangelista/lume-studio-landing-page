import type { CopyValue, IndexPageCopy } from "../../static-data/types";
import { SANITY_PREVIEW_PATH } from "../config";

const LINK_FIELDS = new Set(["href", "meta"]);

function isInternalLink(field: string | null, value: string): boolean {
  if (field === null || !LINK_FIELDS.has(field)) return false;
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  return !value.startsWith(SANITY_PREVIEW_PATH);
}

function prefixValue(value: CopyValue, field: string | null): CopyValue {
  if (typeof value === "string") {
    return isInternalLink(field, value) ? `${SANITY_PREVIEW_PATH}${value}` : value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => prefixValue(item, null));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, prefixValue(nested, key)]),
    );
  }

  return value;
}

export function prefixPreviewLinks(content: IndexPageCopy): IndexPageCopy {
  return prefixValue(content, null) as IndexPageCopy;
}
