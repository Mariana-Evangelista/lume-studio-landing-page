import { copyFromSpec } from "../page-spec";

const headerCopy = copyFromSpec("header", ["brand"]);

/** Copy shared by the document shell before any section is rendered. */
export const globalCopy = {
  siteName: headerCopy.brand,
} as const;
