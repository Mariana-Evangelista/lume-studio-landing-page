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

function withoutMetadata(document: Record<string, unknown>): Record<string, unknown> {
  const next = { ...document };
  delete next._rev;
  delete next._createdAt;
  delete next._updatedAt;
  return next;
}

export const ImportSiteCopyAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!SECTION_TYPES.includes(props.type)) return null;

  async function applyCopy(): Promise<void> {
    setRunning(true);
    setError(null);
    try {
      const parsed = parseSectionDocumentId(props.id);
      if (!parsed) return;

      const value = withoutMedia(parsed.sectionId, sectionValue(parsed.sectionId));
      const publishedId = publishedDocumentId(props.id);
      const transaction = client.transaction();
      transaction.patch(publishedId, (patch) => patch.set(value));

      if (props.draft) {
        transaction.createOrReplace({
          ...withoutMetadata(props.draft as Record<string, unknown>),
          ...value,
          _id: draftDocumentId(publishedId),
          _type: props.type,
        });
      }

      await transaction.commit();
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRunning(false);
    }
  }

  return {
    label: running ? "Importing current copy" : "Import current section copy",
    tone: "primary",
    disabled: running,
    onHandle: () => {
      setError(null);
      setOpen(true);
    },
    dialog: open
      ? {
          type: "confirm",
          tone: "critical",
          message: error
            ? `Import failed: ${error}`
            : "Replace every editable field in this section with the copy rendered by the site?",
          confirmButtonText: "Import copy",
          onConfirm: () => {
            void applyCopy();
          },
          onCancel: () => {
            setError(null);
            setOpen(false);
          },
        }
      : false,
  };
};

export const importSiteCopyAction = ImportSiteCopyAction;
