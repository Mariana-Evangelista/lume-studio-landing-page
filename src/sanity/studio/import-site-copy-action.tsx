import { useState } from "react";
import { useClient, type DocumentActionComponent } from "sanity";
import { mediaRegistry } from "../../images/registry";
import { SANITY_API_VERSION, SANITY_DOCUMENT_TYPE } from "../config";
import { siteContentValue } from "./seed-value";

type PageValue = {
  sections?: Record<string, unknown>;
};

type PagesValue = Record<string, PageValue>;

function deletePath(value: Record<string, unknown>, path: string): void {
  const parts = path.split(".");
  let current: Record<string, unknown> | undefined = value;
  for (const part of parts.slice(0, -1)) {
    const next = current?.[part];
    if (!next || typeof next !== "object") return;
    current = next as Record<string, unknown>;
  }
  if (current) delete current[parts.at(-1) ?? ""];
}

function copyWithoutMedia(): Record<string, unknown> {
  const value = siteContentValue();
  for (const slot of mediaRegistry) {
    deletePath(value, slot.field);
  }
  return value;
}

export const ImportSiteCopyAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);

  if (props.type !== SANITY_DOCUMENT_TYPE) return null;

  async function applyCopy(): Promise<void> {
    setRunning(true);
    try {
      const current = await client.getDocument(props.id);
      const value = copyWithoutMedia();
      const pages = (value.pages ?? {}) as PagesValue;
      const currentPages = (current?.pages ?? {}) as PagesValue;
      for (const [pageId, page] of Object.entries(pages)) {
        page.sections = {
          ...(currentPages[pageId]?.sections ?? {}),
          ...(page.sections ?? {}),
        };
      }
      await client.patch(props.id).set({ pages }).commit();
      props.onComplete();
    } finally {
      setRunning(false);
      setOpen(false);
    }
  }

  return {
    label: running ? "Importing current copy" : "Import current site copy",
    tone: "primary",
    disabled: running,
    onHandle: () => setOpen(true),
    dialog: open
      ? {
          type: "confirm",
          tone: "critical",
          message:
            "Replace every editable copy field with the copy currently rendered by the site?",
          confirmButtonText: "Import copy",
          onConfirm: () => {
            void applyCopy();
          },
          onCancel: () => setOpen(false),
        }
      : false,
  };
};

export const importSiteCopyAction = ImportSiteCopyAction;
