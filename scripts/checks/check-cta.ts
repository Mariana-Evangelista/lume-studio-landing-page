import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fg from "fast-glob";
import { load } from "cheerio";
import { resolvePreviewRoot } from "../preview/preview-root.mjs";

export type CtaError = { path: string; message: string; code: string };
export type CtaResult =
  | { success: true; warnings: string[] }
  | { success: false; errors: CtaError[]; warnings: string[] };

type ManifestCta = {
  text: string;
  href?: string;
  kind?: "link" | "button";
};

type ManifestSection = {
  id: string;
  ctas?: ManifestCta[];
};

type Manifest = {
  sections?: ManifestSection[];
};

type BuiltCta = {
  text: string;
  href: string;
};

function normalize(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sectionHtml(html: string, sectionId: string): string | undefined {
  const marker = `data-section="${sectionId}"`;
  const start = html.indexOf(marker);
  if (start < 0) return undefined;
  const next = html.indexOf("data-section=", start + marker.length);
  return html.slice(start, next < 0 ? html.length : next);
}

function builtCtas(html: string): BuiltCta[] {
  const $ = load(html);
  const ctas: BuiltCta[] = [];

  $("[data-cta]").each((_, element) => {
    const node = $(element);
    if (node.closest("[hidden]").length > 0) return;
    const style = node.attr("style") ?? "";
    if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(style)) return;
    const text = normalize(node.text());
    if (text.length === 0) return;
    ctas.push({ text, href: node.attr("href") ?? "" });
  });

  return ctas;
}

async function readManifest(root: string): Promise<Manifest | undefined> {
  const path = join(root, ".workflow", "design-manifests", "index.json");
  if (!existsSync(path)) return undefined;

  try {
    return JSON.parse(await readFile(path, "utf8")) as Manifest;
  } catch {
    return undefined;
  }
}

export async function checkCta(
  options: { root?: string; sectionId?: string } = {},
): Promise<CtaResult> {
  const root = resolve(options.root ?? process.cwd());
  const dist = resolvePreviewRoot(root);
  const errors: CtaError[] = [];
  const warnings: string[] = [];
  const manifest = await readManifest(root);

  if (!manifest) {
    return {
      success: false,
      errors: [
        {
          path: ".workflow/design-manifests/index.json",
          message: "Missing design manifest. Run npm run design:manifest first.",
          code: "manifest_missing",
        },
      ],
      warnings,
    };
  }

  const htmlFiles = existsSync(dist) ? await fg("**/*.html", { cwd: dist, absolute: true }) : [];
  if (htmlFiles.length === 0) {
    return {
      success: false,
      errors: [
        {
          path: "dist",
          message: "No built HTML found. Run npm run build first.",
          code: "html_missing",
        },
      ],
      warnings,
    };
  }

  const html = (
    await Promise.all(
      htmlFiles
        .filter((file) => !/admin|preview/.test(file))
        .map((file) => readFile(file, "utf8")),
    )
  ).join("\n");

  const sections = (manifest.sections ?? []).filter(
    (section) => !options.sectionId || section.id === options.sectionId,
  );
  if (options.sectionId && sections.length === 0) {
    errors.push({
      path: ".workflow/design-manifests/index.json",
      message: `The design manifest has no section "${options.sectionId}".`,
      code: "cta_section_missing",
    });
    return { success: false, errors, warnings };
  }

  for (const section of sections) {
    const expected = section.ctas ?? [];
    const sectionMarkup = sectionHtml(html, section.id);

    if (!sectionMarkup) {
      if (expected.length > 0) {
        errors.push({
          path: `section "${section.id}"`,
          message: "The built page has no section marker for a section with prototype CTAs.",
          code: "cta_section_missing",
        });
      }
      continue;
    }

    const actual = builtCtas(sectionMarkup);
    const expectedTexts = expected.map((cta) => cta.text);
    const expectedByText = new Map<string, ManifestCta[]>();
    for (const cta of expected) {
      expectedByText.set(cta.text, [...(expectedByText.get(cta.text) ?? []), cta]);
    }

    for (const cta of expected) {
      if (!actual.some((built) => built.text.includes(cta.text))) {
        errors.push({
          path: `section "${section.id}"`,
          message: `Missing prototype CTA "${cta.text}".`,
          code: "cta_missing",
        });
        continue;
      }

      const built = actual.find((candidate) => candidate.text.includes(cta.text));
      const duplicates = expectedByText.get(cta.text) ?? [];
      if (duplicates.length === 1 && cta.href && built && built.href !== cta.href) {
        warnings.push(
          `Section "${section.id}" CTA "${cta.text}" points to "${built.href}" instead of the prototype "${cta.href}".`,
        );
      }
    }

    for (const built of actual) {
      if (!expectedTexts.some((text) => built.text.includes(text))) {
        errors.push({
          path: `section "${section.id}"`,
          message: `CTA "${built.text}" is not present in the prototype.`,
          code: "cta_extra",
        });
      }
    }
  }

  if (errors.length > 0) return { success: false, errors, warnings };
  return { success: true, warnings };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const root = rootIndex >= 0 ? args[rootIndex + 1] : process.cwd();
  const sectionIndex = args.indexOf("--section");
  const sectionId = sectionIndex >= 0 ? args[sectionIndex + 1] : undefined;
  const result = await checkCta({ root, sectionId });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    for (const warning of result.warnings) console.warn(`⚠️  ${warning}`);
    console.warn("Prototype CTA parity checks passed.");
  } else {
    for (const error of result.errors) {
      console.error(`[${error.code}] ${error.path}: ${error.message}`);
    }
  }

  if (!result.success) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
