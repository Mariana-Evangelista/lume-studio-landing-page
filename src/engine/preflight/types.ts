import type { BaseRef } from "../git/base-ref";
import type { PageSpecV2 } from "../schemas";

export type PreflightError = {
  code: string;
  message: string;
  detail?: string;
};

export type PreflightWarning = {
  code: string;
  message: string;
  detail?: string;
};

export type PreflightFailure = {
  success: false;
  errors: PreflightError[];
  warnings: PreflightWarning[];
};

export type PreflightSuccess = {
  success: true;
  pageSpec: PageSpecV2;
  baseRef: BaseRef;
  warnings: PreflightWarning[];
};

export type PreflightResult = PreflightSuccess | PreflightFailure;

export type GhAuthStatus = {
  ok: boolean;
  detail: string;
};

export type GhAuthCheck = () => Promise<GhAuthStatus>;
