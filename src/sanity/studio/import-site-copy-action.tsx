import { useState } from "react";
import { useClient, type DocumentActionComponent } from "sanity";
import { mediaRegistry } from "../../images/registry";
import { SANITY_API_VERSION } from "../config";
import {
  draftDocumentId,
  parseSectionDocumentId,
  publishedDocumentId,
  SECTION_TYPES,
} from "../sections";
import { sectionValue } from "./seed-value";

function withoutMedia(sectionId: string, value: Record<string, unknown>) {
  const next = { ...value };
  for (const slot of mediaRegistry) {
    if (slot.sectionId === sectionId) delete next[slot.fieldName];
  }
  return next;
}

export const ImportSiteCopyAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);

  if (!SECTION_TYPES.includes(props.type)) return null;

  async function applyCopy(): Promise<void> {
    setRunning(true);
    try {
      const parsed = parseSectionDocumentId(props.id);
      if (!parsed) return;

      const value = withoutMedia(parsed.sectionId, sectionValue(parsed.sectionId));
      const publishedId = publishedDocumentId(props.id);
      const transaction = client.transaction();
      transaction.patch(publishedId, (patch) => patch.set(value));
      if (props.draft) {
        transaction.patch(draftDocumentId(publishedId), (patch) => patch.set(value));
      }
      await transaction.commit();
    } finally {
      setRunning(false);
      setOpen(false);
    }
  }

  return {
    label: running ? "Importing current copy" : "Import current section copy",
    tone: "primary",
    disabled: running,
    onHandle: () => setOpen(true),
    dialog: open
      ? {
          type: "confirm",
          tone: "critical",
          message:
            "Replace every editable field in this section with the copy rendered by the site?",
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
