import pageSpecJson from "../../page-spec.json";
import type { PageSpec } from "../types/page-spec";
import { formatPageSpecIssues, pageSpecSchema } from "./page-spec.schema";

/**
 * Parsed at module load so `astro build` fails fast when page-spec.json drifts
 * from the typed contract instead of rendering missing or mistyped copy.
 */
const parsedPageSpec = pageSpecSchema.safeParse(pageSpecJson);

if (!parsedPageSpec.success) {
  throw new Error(
    [
      "page-spec.json does not match the PageSpec contract.",
      formatPageSpecIssues(parsedPageSpec.error),
      "Update page-spec.json to match src/types/page-spec.ts, then rebuild.",
    ].join("\n\n"),
  );
}

/** Validated PageSpec shared by configuration and copy modules. */
export const pageSpec: PageSpec = parsedPageSpec.data;
