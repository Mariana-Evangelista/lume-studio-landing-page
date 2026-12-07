import { useState } from "react";
import { useClient, type DocumentActionComponent } from "sanity";
import { mediaRegistry } from "../../images/registry";
import { SANITY_API_VERSION, SANITY_SECTION_TYPE } from "../config";
import { siteContentValue } from "./seed-value";

function sectionWithMediaRemoved(sectionId: string, value: Record<string, unknown>) {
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

  if (props.type !== SANITY_SECTION_TYPE) return null;

  async function applyCopy(): Promise<void> {
    setRunning(true);
    try {
      const current = await client.getDocument(props.id);
      const sectionId =
        typeof current?.sectionId === "string"
          ? current.sectionId
          : props.id.split(".").slice(1).join(".");
      const pageId =
        typeof current?.pageId === "string" ? current.pageId : (props.id.split(".")[0] ?? "index");
      const pages = siteContentValue().pages as Record<
        string,
        { sections: Record<string, Record<string, unknown>> }
      >;
      const section = pages[pageId]?.sections?.[sectionId];
      if (!section) return;

      const content = {
        ...(current?.content as Record<string, unknown> | undefined),
        [sectionId]: sectionWithMediaRemoved(sectionId, section),
      };
      await client.patch(props.id).set({ content }).commit();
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
