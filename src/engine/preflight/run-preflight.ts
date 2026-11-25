import { resolve } from "node:path";
import type { GitExecutor } from "../git/base-ref";
import { checkPrototypeInputs } from "./prototype-preflight";
import { checkRepositoryPreflight } from "./repository-preflight";
import { loadPageSpec } from "./spec-preflight";
import type { GhAuthCheck, PreflightError, PreflightResult, PreflightWarning } from "./types";

export type RunPreflightOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  git?: GitExecutor;
  checkGhAuth?: GhAuthCheck;
};

export async function runEnginePreflight(
  options: RunPreflightOptions = {},
): Promise<PreflightResult> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const env = options.env ?? process.env;
  const warnings: PreflightWarning[] = [];
  const loaded = await loadPageSpec(cwd);

  if (!loaded.pageSpec) {
    return { success: false, errors: loaded.errors, warnings };
  }

  const design = checkPrototypeInputs(loaded.pageSpec, cwd);
  warnings.push(...design.warnings);

  const repository = await checkRepositoryPreflight(loaded.pageSpec, {
    cwd,
    env,
    git: options.git,
    checkGhAuth: options.checkGhAuth,
  });
  warnings.push(...repository.warnings);

  const errors: PreflightError[] = [...design.errors, ...repository.errors];

  if (!repository.baseRef) {
    if (!errors.some((error) => error.code === "base_ref_unresolved")) {
      errors.push({
        code: "base_ref_unresolved",
        message: "Could not resolve the base ref for the new worktree.",
        detail: "Set BASE_REF or configure origin/HEAD before engine:run.",
      });
    }
    return { success: false, errors, warnings };
  }

  if (errors.length > 0) {
    return { success: false, errors, warnings };
  }

  return {
    success: true,
    pageSpec: loaded.pageSpec,
    baseRef: repository.baseRef,
    warnings,
  };
}
