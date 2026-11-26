import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ContentSectionV2, PageSpecV2 } from "../schemas";
import { findCopyEntry, hasVisibleText } from "./copy-content";

export type SpecContentIssue = {
  path: string;
  message: string;
};

function allSections(spec: PageSpecV2): ContentSectionV2[] {
  return [...spec.content.sections, ...(spec.content.pages ?? []).flatMap((page) => page.sections)];
}

export function validateSpecContent(spec: PageSpecV2, root = process.cwd()): SpecContentIssue[] {
  const issues: SpecContentIssue[] = [];

  if (spec.designReference.type === "prototype") {
    const copyPath = join(root, spec.designReference.root, spec.designReference.copy);

    if (existsSync(copyPath)) {
      let copy: unknown;
      try {
        copy = JSON.parse(readFileSync(copyPath, "utf8"));
      } catch (error) {
        issues.push({
          path: "copy",
          message: `Could not read ${copyPath}: ${(error as Error).message}`,
        });
      }

      if (copy !== undefined) {
        for (const section of allSections(spec)) {
          if (!section.copyKey || section.copy) continue;

          const entry = findCopyEntry(copy, section.copyKey);
          if (entry === undefined) {
            issues.push({
              path: `sections.${section.id}.copyKey`,
              message: `Copy key "${section.copyKey}" is missing from ${copyPath}.`,
            });
            continue;
          }

          if (!hasVisibleText(entry)) {
            issues.push({
              path: `sections.${section.id}.copyKey`,
              message: `Copy key "${section.copyKey}" contains no visible copy.`,
            });
          }
        }
      }
    }
  }

  if (!spec.notFound && existsSync(join(root, "src", "pages", "404.astro"))) {
    issues.push({
      path: "notFound",
      message: "The template has src/pages/404.astro but the PageSpec has no notFound content.",
    });
  }

  return issues;
}
