export type PageSpecGeneratorErrorCode =
  | "invalid_arguments"
  | "rules_missing"
  | "prototype_invalid"
  | "output_exists"
  | "invalid_json"
  | "missing_fields"
  | "font_evidence_missing"
  | "font_download_failed"
  | "invalid_spec";

export class PageSpecGeneratorError extends Error {
  readonly code: PageSpecGeneratorErrorCode;
  readonly details: readonly string[];

  constructor(code: PageSpecGeneratorErrorCode, message: string, details: readonly string[] = []) {
    super(message);
    this.name = "PageSpecGeneratorError";
    this.code = code;
    this.details = details;
  }
}
