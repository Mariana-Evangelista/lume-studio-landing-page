import { access, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { indexPageCopy } from "../../static-data";
import { siteContent } from "../../static-data/site-content";
import { applyPageOverrides } from "../overrides";
import { SANITY_SECTION_TYPE } from "../config";
import { composeSectionContentDocument, type SectionContentDocument } from "../sections";
import type { QueryClient } from "./client-types";

type CopyDocument = Record<string, unknown>;

export type PromoteCopyOptions = {
  readonly root: string;
  readonly client: QueryClient;
  readonly drafts?: boolean;
  readonly dryRun?: boolean;
  readonly force?: boolean;
  readonly strict?: boolean;
  readonly base?: typeof siteContent;
  readonly contentPath?: string;
};

export type PromoteCopyResult = {
  readonly source: string;
  readonly changed: boolean;
  readonly promoted: ReturnType<typeof applyPageOverrides>;
  readonly fallbacks: readonly string[];
};

const CONTENT_PATH = "src/static-data/site-content.ts";

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

function emitContent(next: typeof siteContent): string {
  return `import type { SiteContent } from "./types";\n\nexport const siteContent = ${JSON.stringify(next, null, 2)} as const satisfies SiteContent;\n`;
}

function fallbackPaths(base: unknown, promoted: unknown, source: unknown, path = ""): string[] {
  if (Array.isArray(base)) {
    const sources = Array.isArray(source) ? source : [];
    const values = Array.isArray(promoted) ? promoted : [];
    return base.flatMap((item, index) =>
      fallbackPaths(item, values[index], sources[index], `${path}[${index}]`),
    );
  }

  if (base && typeof base === "object") {
    const sources = source && typeof source === "object" ? (source as Record<string, unknown>) : {};
    const values =
      promoted && typeof promoted === "object" ? (promoted as Record<string, unknown>) : {};
    return Object.keys(base as Record<string, unknown>).flatMap((key) =>
      fallbackPaths(
        (base as Record<string, unknown>)[key],
        values[key],
        sources[key],
        path ? `${path}.${key}` : key,
      ),
    );
  }

  if (promoted === base && source !== undefined && source !== base) return [path];
  return [];
}

export async function promoteCopy(options: PromoteCopyOptions): Promise<PromoteCopyResult> {
  if (!options.force && (await exists(join(options.root, "prototype/copy.json")))) {
    throw new Error(
      "prototype/copy.json exists; the promotion is for the ejected project. Pass --force to override.",
    );
  }

  const query = `*[_type == "${SANITY_SECTION_TYPE}"]{pageId, sectionId, content}`;
  const scoped = options.drafts
    ? (options.client.withConfig?.({ perspective: "drafts" }) ?? options.client)
    : options.client;
  const documents = await scoped.fetch(query);
  const document = composeSectionContentDocument(
    (Array.isArray(documents) ? documents : []) as SectionContentDocument[],
  );
  if (Object.keys(document.pages).length === 0) {
    throw new Error("The sectionContent documents are empty or missing.");
  }

  const promoted = applyPageOverrides(indexPageCopy, document as CopyDocument);
  const sourceSections = ((
    document as { pages?: { index?: { sections?: Record<string, unknown> } } }
  ).pages?.index?.sections ?? {}) as Record<string, unknown>;
  const fallbacks = fallbackPaths(indexPageCopy, promoted, sourceSections);
  if (options.strict && fallbacks.length > 0) {
    throw new Error(`Copy fields fell back to the code baseline: ${fallbacks.join(", ")}`);
  }
  const base = options.base ?? siteContent;
  const next = {
    ...base,
    pages: {
      ...base.pages,
      index: {
        ...base.pages.index,
        sections: {
          ...base.pages.index.sections,
          header: promoted.header,
          hero: promoted.hero,
          "about-introduction": promoted.aboutIntroduction,
          "about-classes": promoted.aboutClasses,
          "about-first-visit": promoted.aboutFirstVisit,
          "about-instructors": promoted.aboutInstructors,
          "about-testimonials": promoted.aboutTestimonials,
          pricing: promoted.pricing,
          faq: promoted.faq,
          "visit-details": promoted.visitDetails,
          footer: promoted.footer,
        },
      },
    },
  } as typeof siteContent;

  const source = emitContent(next);
  const path = join(options.root, options.contentPath ?? CONTENT_PATH);
  const current = await readFile(path, "utf8").catch(() => "");
  const semanticChange = JSON.stringify(next) !== JSON.stringify(base);
  const changed = semanticChange && current !== source;

  if (!options.dryRun && changed) {
    const temporary = `${path}.tmp`;
    await writeFile(temporary, source, "utf8");
    try {
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }

  return { source, changed, promoted, fallbacks };
}

export async function checkCopy(options: PromoteCopyOptions): Promise<{
  changed: boolean;
  promoted: ReturnType<typeof applyPageOverrides>;
  fallbacks: readonly string[];
}> {
  const result = await promoteCopy({ ...options, dryRun: true });
  return { changed: result.changed, promoted: result.promoted, fallbacks: result.fallbacks };
}
