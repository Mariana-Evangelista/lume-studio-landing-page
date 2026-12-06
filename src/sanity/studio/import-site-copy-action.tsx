import { useState } from "react";
import { useClient, type DocumentActionComponent } from "sanity";
import { mediaRegistry } from "../../images/registry";
import { SANITY_API_VERSION, SANITY_DOCUMENT_TYPE } from "../config";
import { siteContentValue } from "./seed-value";

function copyWithoutMedia(): Record<string, unknown> {
  const value = siteContentValue();
  for (const slot of mediaRegistry) {
    const [section, name] = slot.field.split(".");
    const sectionValue = value[section];
    if (!sectionValue || typeof sectionValue !== "object") continue;
    delete (sectionValue as Record<string, unknown>)[name];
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
      await client.patch(props.id).set(copyWithoutMedia()).commit();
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
          message: "Replace every editable field with the copy currently rendered by the site?",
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
