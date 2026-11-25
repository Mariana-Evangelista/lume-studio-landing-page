import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PageSpecGeneratorError } from "../../../../scripts/page-spec/errors";
import {
  extractJsonDocument,
  PAGE_SPEC_SCHEMA_REFERENCE,
  parseGeneratorResponse,
  serializePageSpec,
  validateGeneratedPageSpec,
} from "../../../../scripts/page-spec/output";

const VALID_SPEC = JSON.parse(
  readFileSync(
    join(process.cwd(), "tests", "engine", "fixtures", "page-spec-v2", "valid-single-locale.json"),
    "utf8",
  ),
) as Record<string, unknown>;

function errorCode(error: unknown): string | undefined {
  return error instanceof PageSpecGeneratorError ? error.code : undefined;
}

describe("extractJsonDocument", () => {
  it("reads a JSON object wrapped in markdown fences", () => {
    expect(extractJsonDocument('```json\n{"schemaVersion":2}\n```')).toEqual({ schemaVersion: 2 });
  });

  it("reports a response without JSON", () => {
    try {
      extractJsonDocument("I cannot help with that.");
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_json");
    }
  });

  it("reports malformed JSON", () => {
    try {
      extractJsonDocument('{"schemaVersion": 2');
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_json");
    }
  });
});

describe("parseGeneratorResponse", () => {
  it("accepts a valid PageSpec v2 document", () => {
    const parsed = parseGeneratorResponse(JSON.stringify(VALID_SPEC));

    expect(parsed.kind).toBe("spec");
    if (parsed.kind !== "spec") return;
    expect(parsed.data.schemaVersion).toBe(2);
    expect(parsed.data.project.id).toBe("acme-saas");
  });

  it("accepts the missing-facts envelope", () => {
    expect(parseGeneratorResponse('{"missing":["project.baseUrl is required"]}')).toEqual({
      kind: "missing",
      fields: ["project.baseUrl is required"],
    });
  });

  it("rejects an empty missing-facts envelope", () => {
    try {
      parseGeneratorResponse('{"missing":[]}');
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_json");
    }
  });

  it("rejects non-string missing facts", () => {
    try {
      parseGeneratorResponse('{"missing":[42]}');
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_json");
    }
  });

  it("rejects a non-object document", () => {
    try {
      parseGeneratorResponse('["not","a","PageSpec"]');
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_json");
    }
  });
});

describe("validateGeneratedPageSpec", () => {
  it("rejects schema violations", () => {
    try {
      validateGeneratedPageSpec({ ...VALID_SPEC, schemaVersion: 1 });
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_spec");
    }
  });

  it("reports semantic violations", () => {
    const duplicateRoutes = {
      ...VALID_SPEC,
      acceptance: { routes: ["/", "/"], maxRepairAttempts: 3 },
    };

    try {
      validateGeneratedPageSpec(duplicateRoutes);
      expect.unreachable();
    } catch (error) {
      expect(errorCode(error)).toBe("invalid_spec");
      expect((error as PageSpecGeneratorError).details.join("\n")).toContain("duplicate_route");
    }
  });

  it("reports a prototype page without a source", () => {
    const missingSource = structuredClone(VALID_SPEC) as Record<string, unknown>;
    (missingSource.project as Record<string, unknown>).siteType = "institutional";
    missingSource.content = {
      pages: [
        {
          id: "home",
          path: "/",
          name: "Home",
          type: "institutional",
          sections: [{ id: "hero", type: "hero", order: 0, copyKey: "hero" }],
        },
      ],
    };
    missingSource.acceptance = { routes: ["/"], maxRepairAttempts: 3 };

    try {
      validateGeneratedPageSpec(missingSource);
      expect.unreachable();
    } catch (error) {
      expect((error as PageSpecGeneratorError).details.join("\n")).toContain(
        "prototype_source_missing",
      );
    }
  });
});

describe("serializePageSpec", () => {
  it("adds the schema reference and keeps schemaVersion 2", () => {
    const validated = validateGeneratedPageSpec(VALID_SPEC);
    const serialized = serializePageSpec(validated.data);

    expect(serialized.endsWith("\n")).toBe(true);
    expect(serialized.startsWith(`{\n  "$schema": "${PAGE_SPEC_SCHEMA_REFERENCE}"`)).toBe(true);
    expect(JSON.parse(serialized).schemaVersion).toBe(2);
  });
});
