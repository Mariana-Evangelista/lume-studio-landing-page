import { CANONICAL_INDEX_PAGE_ID } from "../normalizers/page-spec-v2";
import type { PageSpecV2 } from "../schemas/page-spec-v2";
import type { WorkflowTask } from "../schemas/workflow-task";

export type MissingSpecPartition = {
  blockers: string[];
  deferred: string[];
};

function identifiersForTask(task: WorkflowTask, pageSpec: PageSpecV2): string[] {
  const page = task.pageId
    ? pageSpec.content.pages.find((candidate) => candidate.id === task.pageId)
    : undefined;
  const section = page?.sections.find((candidate) => candidate.id === task.sectionId);

  return [
    task.id,
    task.sectionId && task.sectionId !== "global" ? task.sectionId : "",
    section?.copyKey ?? "",
    ...(task.sectionId === "global" ? [task.pageId ?? ""] : []),
    ...task.files.owned,
  ].filter((value) => value.length > 0);
}

function foreignIdentifiers(task: WorkflowTask, pageSpec: PageSpecV2): string[] {
  const pages = pageSpec.content.pages;
  const pageIds = pages.map((page) => page.id);
  const sectionIds = pages.flatMap((page) => page.sections.map((section) => section.id));
  const copyKeys = pages.flatMap((page) => page.sections.map((section) => section.copyKey ?? ""));
  const globalSections = pageSpec.content.sections.map((section) => section.id);
  const globalCopyKeys = pageSpec.content.sections.map((section) => section.copyKey ?? "");

  return [...pageIds, ...sectionIds, ...copyKeys, ...globalSections, ...globalCopyKeys].filter(
    (value, index, all) =>
      value.length > 0 &&
      value !== task.pageId &&
      value !== task.sectionId &&
      all.indexOf(value) === index,
  );
}

function mentions(value: string, identifiers: readonly string[]): boolean {
  const normalized = value.toLowerCase();
  return identifiers.some(
    (identifier) => identifier.length > 0 && normalized.includes(identifier.toLowerCase()),
  );
}

const LATER_TASK_MARKERS = [
  "og:image",
  "og image",
  "open graph",
  "twitter card",
  "favicon",
  "apple-touch-icon",
  "icon-192",
  "icon-512",
  "robots.txt",
  "sitemap",
  "site.webmanifest",
  "404 page",
  "end-to-end",
  "e2e",
  "visual snapshot",
  "seo report",
  "qa report",
  "cro report",
];

function isLaterTaskGap(task: WorkflowTask, item: string): boolean {
  if (task.agent === "seo-auditor" || task.id.includes("seo-assets")) return false;
  const normalized = item.toLowerCase();
  return LATER_TASK_MARKERS.some((marker) => normalized.includes(marker));
}

function isImplicitLandingPageGap(task: WorkflowTask, pageSpec: PageSpecV2, item: string): boolean {
  if (
    pageSpec.project.siteType !== "landing" ||
    pageSpec.content.pages.length !== 0 ||
    task.pageId !== CANONICAL_INDEX_PAGE_ID
  ) {
    return false;
  }

  const normalized = item.toLowerCase();
  return (
    normalized.includes("content.pages") &&
    (normalized.includes("content.sections") ||
      normalized.includes("landing") ||
      normalized.includes("implicit"))
  );
}

/**
 * Separates blockers for the current task from gaps that belong to a later
 * section or page. Unknown items stay blockers so the agent cannot hide a real
 * gap behind a vague sentence.
 */
export function partitionMissingSpec(
  task: WorkflowTask,
  missingSpec: readonly string[],
  pageSpec: PageSpecV2,
): MissingSpecPartition {
  if (task.sectionId === "global" && !task.pageId) {
    return { blockers: [...missingSpec], deferred: [] };
  }

  const own = identifiersForTask(task, pageSpec);
  const foreign = foreignIdentifiers(task, pageSpec);

  const blockers: string[] = [];
  const deferred: string[] = [];

  for (const item of missingSpec) {
    if (isImplicitLandingPageGap(task, pageSpec, item)) {
      deferred.push(item);
      continue;
    }
    if (mentions(item, own)) {
      blockers.push(item);
      continue;
    }
    if (mentions(item, foreign)) {
      deferred.push(item);
      continue;
    }
    if (isLaterTaskGap(task, item)) {
      deferred.push(item);
      continue;
    }
    blockers.push(item);
  }

  return { blockers, deferred };
}
