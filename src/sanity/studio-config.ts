import { defineConfig } from "sanity";
import { structureTool, type StructureBuilder } from "sanity/structure";

import type { StudioSettings } from "../types/global";
import { SITE_CONTENT_DOCUMENT_ID } from "./queries";
import { schemaTypes, siteCopyType } from "./schemas";

/**
 * One fixed singleton, no document list. The Studio never exposes page
 * creation, section ordering or any document type beyond the allowlisted
 * content document.
 */
const editorialStructure = (S: StructureBuilder) =>
  S.list()
    .title("Editorial content")
    .items([
      S.listItem()
        .title("Site copy")
        .id(SITE_CONTENT_DOCUMENT_ID)
        .child(
          S.document()
            .schemaType(siteCopyType.name)
            .documentId(SITE_CONTENT_DOCUMENT_ID),
        ),
    ]);

export const createStudioConfig = (settings: StudioSettings) =>
  defineConfig({
    name: "default",
    title: "Lume Studio",
    basePath: "/",
    projectId: settings.projectId,
    dataset: settings.dataset,
    apiVersion: settings.apiVersion,
    schema: {
      types: schemaTypes,
    },
    plugins: [
      structureTool({
        structure: editorialStructure,
      }),
    ],
    document: {
      actions: (actions, { schemaType }) =>
        schemaType === siteCopyType.name
          ? actions.filter((actionComponent) => {
              const name = (actionComponent as { action?: string }).action;
              return name !== "duplicate" && name !== "delete";
            })
          : actions,
    },
  });
