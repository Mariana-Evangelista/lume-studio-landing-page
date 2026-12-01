import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fg from "fast-glob";

export type MotionError = { path: string; message: string; code: string };
export type MotionResult =
  | { success: true; warnings: string[] }
  | { success: false; errors: MotionError[]; warnings: string[] };

type AnimationKind = "keyframes" | "reveal" | "drift" | "transition";

type ManifestAnimation = {
  name: string;
  target: string;
  kind?: AnimationKind;
  selector?: string;
  reducedMotion?: boolean;
};

type ManifestSection = {
  id: string;
  animations?: ManifestAnimation[];
};

type Manifest = {
  sections?: ManifestSection[];
};

async function readManifest(root: string): Promise<Manifest | undefined> {
  const path = join(root, ".workflow", "design-manifests", "index.json");
  if (!existsSync(path)) return undefined;

  try {
    return JSON.parse(await readFile(path, "utf8")) as Manifest;
  } catch {
    return undefined;
  }
}

async function readBuiltSources(
  dist: string,
): Promise<{ html: string; css: string; htmlFiles: string[] }> {
  if (!existsSync(dist)) return { html: "", css: "", htmlFiles: [] };

  const htmlFiles = await fg("**/*.html", { cwd: dist, absolute: true });
  const cssFiles = await fg("**/*.css", { cwd: dist, absolute: true });
  const html = (await Promise.all(htmlFiles.map((file) => readFile(file, "utf8")))).join("\n");
  const css = (await Promise.all(cssFiles.map((file) => readFile(file, "utf8")))).join("\n");

  return { html, css, htmlFiles };
}

function animationKind(animation: ManifestAnimation): AnimationKind {
  if (animation.kind) return animation.kind;
  if (animation.target.includes("data-drift")) return "drift";
  if (animation.target.includes("data-reveal")) return "reveal";
  if (animation.name) return "keyframes";
  return "transition";
}

function hasReducedMotionRule(css: string): boolean {
  return /prefers-reduced-motion/i.test(css);
}

function hasMotionGate(css: string): boolean {
  return /html\.motion/i.test(css);
}

function hasKeyframes(css: string, name: string): boolean {
  return new RegExp(`@keyframes\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
    css,
  );
}

function hasAnimationUse(css: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`animation(?:-name)?\\s*:[^;{}]*\\b${escaped}\\b`, "i").test(css);
}

export async function checkMotion(
  options: { root?: string; sectionId?: string } = {},
): Promise<MotionResult> {
  const root = resolve(options.root ?? process.cwd());
  const errors: MotionError[] = [];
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

  const { html, css, htmlFiles } = await readBuiltSources(join(root, "dist"));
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

  const sections = (manifest.sections ?? []).filter(
    (section) => !options.sectionId || section.id === options.sectionId,
  );
  if (options.sectionId && sections.length === 0) {
    errors.push({
      path: ".workflow/design-manifests/index.json",
      message: `The design manifest has no section "${options.sectionId}".`,
      code: "motion_section_missing",
    });
    return { success: false, errors, warnings };
  }

  const animations = sections.flatMap((section) =>
    (section.animations ?? []).map((animation) => ({ section, animation })),
  );

  if (animations.length === 0) {
    warnings.push("The design manifest declares no animations.");
    return { success: true, warnings };
  }

  for (const { section, animation } of animations) {
    const relative = `section "${section.id}" animation "${animation.name}"`;
    const kind = animationKind(animation);

    if (!html.includes(`data-section="${section.id}"`)) {
      errors.push({
        path: relative,
        message: `The built page has no section marker for "${section.id}".`,
        code: "motion_section_missing",
      });
    }

    if (kind === "reveal" && !/data-reveal/.test(html)) {
      errors.push({
        path: relative,
        message: "Reveal animation is declared but data-reveal is absent from the built HTML.",
        code: "motion_marker_missing",
      });
    }

    if (kind === "drift" && !/data-drift/.test(html)) {
      errors.push({
        path: relative,
        message: "Drift animation is declared but data-drift is absent from the built HTML.",
        code: "motion_marker_missing",
      });
    }

    if (kind === "keyframes" && !hasKeyframes(css, animation.name)) {
      errors.push({
        path: relative,
        message: `Missing @keyframes "${animation.name}" in the built CSS.`,
        code: "motion_keyframes_missing",
      });
    } else if (kind === "keyframes" && !hasAnimationUse(css, animation.name)) {
      errors.push({
        path: relative,
        message: `@keyframes "${animation.name}" exists but no selector applies it.`,
        code: "motion_animation_missing",
      });
    }

    if (kind === "transition" && !/transition/i.test(css)) {
      errors.push({
        path: relative,
        message: "Transition animation is declared but the built CSS has no transition rule.",
        code: "motion_transition_missing",
      });
    }
  }

  if (!hasReducedMotionRule(css)) {
    errors.push({
      path: "dist/**/*.css",
      message: "Missing a prefers-reduced-motion rule for the declared animations.",
      code: "motion_reduced_motion_missing",
    });
  }

  const needsMotionGate = animations.some(({ animation }) =>
    ["reveal", "drift"].includes(animationKind(animation)),
  );
  if (needsMotionGate && !hasMotionGate(css)) {
    errors.push({
      path: "dist/**/*.css",
      message:
        "Reveal and drift animations must be gated by html.motion so content stays visible without JavaScript.",
      code: "motion_no_js_fallback_missing",
    });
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
  const result = await checkMotion({ root, sectionId });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    console.warn("Prototype motion parity checks passed.");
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
