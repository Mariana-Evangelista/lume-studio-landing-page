import { useEffect, useRef } from "react";
import { draftRemoved } from "./draft-revisions";

const DRAFT_POLL_INTERVAL_MS = 2_000;

export function PreviewDraftWatch() {
  const draftsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll(): Promise<void> {
      const response = await fetch("/preview/drafts", { cache: "no-store" }).catch(() => null);

      if (response?.ok) {
        const payload = (await response.json().catch(() => null)) as { drafts?: unknown } | null;
        const drafts = Array.isArray(payload?.drafts) ? payload.drafts : [];
        const next = new Set(drafts.filter((id): id is string => typeof id === "string"));

        if (draftRemoved(draftsRef.current, next)) {
          window.location.reload();
          return;
        }

        draftsRef.current = next;
      }

      if (!cancelled) timer = setTimeout(() => void poll(), DRAFT_POLL_INTERVAL_MS);
    }

    void poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return null;
}
