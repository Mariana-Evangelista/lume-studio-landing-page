import { useClient, type DocumentActionComponent } from "sanity";
import { SANITY_API_VERSION, SANITY_DOCUMENT_TYPE } from "../config";

export const PublishTestAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  if (props.type !== SANITY_DOCUMENT_TYPE) return null;
  if (typeof window === "undefined") return null;
  if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) return null;

  async function run(): Promise<void> {
    const document = await client.getDocument(props.id);
    await fetch("/api/sanity/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _rev: document?._rev ?? "" }),
    });
    props.onComplete();
  }

  return {
    label: "Publish and test (dev)",
    tone: "primary",
    onHandle: () => {
      void run();
    },
  };
};

export const publishTestAction = PublishTestAction;
