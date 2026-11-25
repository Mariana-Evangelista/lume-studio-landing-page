import { PageSpecV2Schema, type PageSpecV2 } from "../../src/engine/schemas/page-spec-v2";
import { validatePageSpecV2 } from "../../src/engine/validators/page-spec-v2";
import { PageSpecGeneratorError } from "./errors";

export const PAGE_SPEC_SCHEMA_REFERENCE = "./page-spec.schema.json";

export type MissingFieldsReport = {
  kind: "missing";
  fields: string[];
};

export type PageSpecDocument = {
  kind: "spec";
  data: PageSpecV2;
};

export type GeneratorResponse = MissingFieldsReport | PageSpecDocument;

function preview(text: string): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > 400 ? `${compact.slice(0, 400)}...` : compact;
}

export function extractJsonDocument(text: string): unknown {
  const withoutFences = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new PageSpecGeneratorError(
      "invalid_json",
      "The page-spec-generator response did not contain a JSON object.",
      [preview(text)],
    );
  }

  try {
    return JSON.parse(withoutFences.slice(start, end + 1));
  } catch (error) {
    throw new PageSpecGeneratorError(
      "invalid_json",
      "The page-spec-generator response is not valid JSON.",
      [(error as Error).message, preview(text)],
    );
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readMissingFields(document: Record<string, unknown>): string[] | undefined {
  if (!("missing" in document) || "schemaVersion" in document) {
    return undefined;
  }

  const missing = document.missing;
  if (!Array.isArray(missing) || missing.some((entry) => typeof entry !== "string")) {
    throw new PageSpecGeneratorError(
      "invalid_json",
      'The missing-facts response must contain {"missing": string[]}.',
    );
  }

  if (missing.length === 0) {
    throw new PageSpecGeneratorError(
      "invalid_json",
      "The generator reported an empty missing-facts list instead of a PageSpec.",
    );
  }

  return missing.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

function formatIssue(path: readonly PropertyKey[], message: string): string {
  const location = path.length > 0 ? path.map(String).join(".") : "(root)";
  return `${location}: ${message}`;
}

export function validateGeneratedPageSpec(value: unknown): PageSpecDocument {
  const parsed = PageSpecV2Schema.safeParse(value);
  if (!parsed.success) {
    throw new PageSpecGeneratorError(
      "invalid_spec",
      "The generated document does not match the PageSpec v2 schema.",
      parsed.error.issues.map((issue) => formatIssue(issue.path, issue.message)),
    );
  }

  const validated = validatePageSpecV2(parsed.data);
  if (!validated.success) {
    throw new PageSpecGeneratorError(
      "invalid_spec",
      "The generated document violates the PageSpec v2 contract.",
      validated.errors.map((error) => `${error.path}: ${error.message} (${error.code})`),
    );
  }

  return { kind: "spec", data: validated.data };
}

export function parseGeneratorResponse(text: string): GeneratorResponse {
  const document = extractJsonDocument(text);
  if (!isPlainObject(document)) {
    throw new PageSpecGeneratorError(
      "invalid_json",
      "The page-spec-generator response must be a JSON object.",
      [preview(text)],
    );
  }

  const missing = readMissingFields(document);
  return missing ? { kind: "missing", fields: missing } : validateGeneratedPageSpec(document);
}

export function serializePageSpec(data: PageSpecV2): string {
  return `${JSON.stringify({ $schema: PAGE_SPEC_SCHEMA_REFERENCE, ...data }, null, 2)}\n`;
}
