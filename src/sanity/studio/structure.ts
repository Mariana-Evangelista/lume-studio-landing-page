import type { StructureBuilder } from "sanity/structure";
import { sectionTypeName } from "../sections";
import { studioPages } from "./section-manifest";

export function structure(S: StructureBuilder) {
  return S.list()
    .title("Content")
    .items([
      ...studioPages.map((page) =>
        S.listItem()
          .title(page.title)
          .id(page.id)
          .child(
            S.list()
              .title(page.title)
              .items(
                page.sections.map((section) =>
                  S.listItem()
                    .title(section.title)
                    .id(`${page.id}.${section.id}`)
                    .child(
                      S.document()
                        .schemaType(sectionTypeName(page.id, section.id))
                        .documentId(`${page.id}.${section.id}`),
                    ),
                ),
              ),
          ),
      ),
      S.listItem()
        .title("Deploy status")
        .id("deploymentStatus")
        .child(S.document().schemaType("deploymentStatus").documentId("deploymentStatus")),
    ]);
}
