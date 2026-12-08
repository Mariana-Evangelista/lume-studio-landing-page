import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { checkEjectReady, type EjectReadyResult } from "../eject/eject-ready";

export type FinalizeCommand = {
  readonly script: string;
  readonly label: string;
};

export const FINALIZE_STEPS: readonly FinalizeCommand[] = [
  { script: "lint", label: "Product lint" },
  { script: "typecheck", label: "Astro and TypeScript checks" },
  { script: "build", label: "Production build" },
  { script: "check:media", label: "Media format and folder gate" },
  { script: "check:environment", label: "Deployment environment gate" },
  { script: "check:pipeline", label: "Production pipeline gate" },
  { script: "test:unit", label: "Unit tests" },
  { script: "test:integration", label: "Integration tests" },
  { script: "test:e2e:visual:update", label: "Freeze final visual baselines" },
  { script: "test:e2e", label: "End-to-end and visual gates" },
  { script: "check:imports", label: "Approved import gate" },
  { script: "check:integrations", label: "Sanity and preview integration gate" },
  { script: "check:security", label: "Security and cache gate" },
  { script: "check:motion", label: "Prototype motion parity gate" },
  { script: "check:cta", label: "Prototype CTA parity gate" },
  { script: "check:links", label: "External link behavior gate" },
  { script: "check:code-quality", label: "Clean Astro output gate" },
  { script: "check:lockfile", label: "Manifest and lockfile consistency gate" },
  { script: "format:check", label: "Prettier formatting gate" },
  { script: "check:eject-ready", label: "Eject readiness gate" },
];

export const DESIGN_MANIFEST_PATH = ".workflow/design-manifests/index.json";

export const DESIGN_MANIFEST_COMMAND: FinalizeCommand = {
  script: "design:manifest",
  label: "Design manifest generation",
};

export function needsDesignManifest(root: string): boolean {
  return (
    !existsSync(resolve(root, DESIGN_MANIFEST_PATH)) && existsSync(resolve(root, "prototype"))
  );
}

/** Workflow artifacts that `engine:finalize` must never remove. */
export const FINALIZE_WORKFLOW_MARKERS = [
  "page-spec.json",
  "src/engine",
  "src/mastra",
  "openspec",
] as const;

export type CommandResult = {
  readonly ok: boolean;
  readonly exitCode: number | null;
};

export type CommandRunner = (
  command: FinalizeCommand,
  options: { cwd: string },
) => Promise<CommandResult>;

export type FinalizeStepResult = {
  readonly script: string;
  readonly label: string;
  readonly ok: boolean;
  readonly skipped: boolean;
};

export type FinalizeResult = {
  readonly success: boolean;
  readonly steps: FinalizeStepResult[];
  readonly readiness: EjectReadyResult;
  readonly preserved: boolean;
  readonly missingMarkers: string[];
  readonly errors: string[];
};

export type FinalizeOptions = {
  readonly root?: string;
  readonly run?: CommandRunner;
  readonly skipGates?: boolean;
  readonly updateBaselines?: boolean;
  readonly log?: (message: string) => void;
};

function npmExecutable(): string {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

export function spawnNpmRunner(): CommandRunner {
  return (command, { cwd }) =>
    new Promise((resolvePromise) => {
      const child = spawn(npmExecutable(), ["run", command.script], {
        cwd,
        stdio: "inherit",
        shell: process.platform === "win32",
      });

      child.on("error", () => resolvePromise({ ok: false, exitCode: null }));
      child.on("close", (code) => resolvePromise({ ok: code === 0, exitCode: code }));
    });
}

/**
 * Runs every product gate, refreshes the final Astro baselines, and validates
 * that the site is ready to hand off. It only reads workflow files; nothing is
 * cleaned up or deleted here.
 */
export async function finalizeSite(options: FinalizeOptions = {}): Promise<FinalizeResult> {
  const root = resolve(options.root ?? process.cwd());
  const log = options.log ?? (() => undefined);
  const run = options.run ?? spawnNpmRunner();
  const skipGates = options.skipGates ?? false;
  const updateBaselines = options.updateBaselines ?? true;

  const steps = updateBaselines
    ? FINALIZE_STEPS
    : FINALIZE_STEPS.filter((step) => step.script !== "test:e2e:visual:update");

  const markers = FINALIZE_WORKFLOW_MARKERS.filter((path) => existsSync(resolve(root, path)));
  const stepResults: FinalizeStepResult[] = [];
  const errors: string[] = [];

  let blocked = false;
  if (!skipGates && needsDesignManifest(root)) {
    log(`running ${DESIGN_MANIFEST_COMMAND.script} — ${DESIGN_MANIFEST_COMMAND.label}`);
    const prepared = await run(DESIGN_MANIFEST_COMMAND, { cwd: root });
    stepResults.push({
      script: DESIGN_MANIFEST_COMMAND.script,
      label: DESIGN_MANIFEST_COMMAND.label,
      ok: prepared.ok,
      skipped: false,
    });

    if (!prepared.ok) {
      errors.push(
        `${DESIGN_MANIFEST_COMMAND.script} failed with exit code ${prepared.exitCode ?? "unknown"}`,
      );
      blocked = true;
    }
  }

  for (const step of steps) {
    if (blocked) {
      break;
    }
    if (skipGates) {
      log(`skipped ${step.script} (--skip-gates)`);
      stepResults.push({
        script: step.script,
        label: step.label,
        ok: true,
        skipped: true,
      });
      continue;
    }

    log(`running ${step.script} — ${step.label}`);
    const result = await run(step, { cwd: root });
    stepResults.push({
      script: step.script,
      label: step.label,
      ok: result.ok,
      skipped: false,
    });

    if (!result.ok) {
      errors.push(`${step.script} failed with exit code ${result.exitCode ?? "unknown"}`);
      break;
    }
  }

  const readiness = await checkEjectReady({ root });
  if (!readiness.success) {
    errors.push(`check:eject-ready found ${readiness.violations.length} workflow dependency(ies)`);
  }

  const missingMarkers = markers.filter((path) => !existsSync(resolve(root, path)));
  if (missingMarkers.length > 0) {
    errors.push(`engine:finalize removed workflow files: ${missingMarkers.join(", ")}`);
  }

  return {
    success: errors.length === 0,
    steps: stepResults,
    readiness,
    preserved: missingMarkers.length === 0,
    missingMarkers,
    errors,
  };
}
