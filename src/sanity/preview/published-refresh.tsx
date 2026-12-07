import { useEffect, useRef } from "react";
import { usePresentationQuery } from "@sanity/visual-editing/react";
import { SECTION_TYPES } from "../sections";
import { publishedRevisionChanged } from "./published-revision";

type RevisionDocument = {
  _id?: unknown;
  _rev?: unknown;
};

const REVISION_QUERY = `*[_type in $sectionTypes]{_id, _rev}`;
const PUBLISHED_REFRESH_DELAY_MS = 1_000;

export function PreviewPublishedRefresh() {
  const { data, perspective } = usePresentationQuery({
    query: REVISION_QUERY,
    params: { sectionTypes: SECTION_TYPES },
    stega: false,
  });
  const revisionsRef = useRef<Map<string, string> | null>(null);

  useEffect(() => {
    if (!Array.isArray(data)) return;

    const next = new Map<string, string>();
    for (const document of data as RevisionDocument[]) {
      if (typeof document?._id !== "string" || typeof document._rev !== "string") continue;
      next.set(document._id, document._rev);
    }

    const previous = revisionsRef.current;
    revisionsRef.current = next;

    if (perspective !== "published" || !publishedRevisionChanged(previous, next)) return;

    const timer = setTimeout(() => window.location.reload(), PUBLISHED_REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [data, perspective]);

  return null;
}
