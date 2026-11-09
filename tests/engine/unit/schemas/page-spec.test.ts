import { describe, it, expect } from "vitest";
import { PageSpecSchema } from "../../../../src/engine/schemas";
import validFixture from "../../fixtures/valid/landing-page-example.json" with { type: "json" };
import missingId from "../../fixtures/invalid/missing-project-id.json" with { type: "json" };

describe("PageSpecSchema", () => {
  it("accepts a valid fixture", () => {
    const result = PageSpecSchema.safeParse(validFixture);
    expect(result.success).toBe(true);
  });

  it("accepts institutional pages and integrations", () => {
    const result = PageSpecSchema.safeParse({
      ...validFixture,
      project: { ...validFixture.project, siteType: "institutional" },
      content: {
        sections: [],
        pages: [
          {
            id: "home",
            path: "/",
            name: "Home",
            type: "institutional",
            sections: validFixture.content.sections,
          },
        ],
      },
      acceptance: { ...validFixture.acceptance, routes: ["/"] },
      libraries: {
        ...validFixture.libraries,
        allowed: [...validFixture.libraries.allowed, "@sanity/client"],
      },
      integrations: {
        sanity: { projectId: "project", dataset: "production" },
      },
    });

    expect(result.success).toBe(true);
  });

  it("rejects missing project.id", () => {
    const result = PageSpecSchema.safeParse(missingId);
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues).toHaveLength(1);

      expect(result.error.issues[0].path).toEqual(["project", "id"]);
      expect(result.error.issues[0].code).toBe("invalid_type");
      expect(result.error.issues[0].message).toBe(
        "Invalid input: expected string, received undefined"
      );
    }
  });

  it("rejects empty libraries.allowed", () => {
    const result = PageSpecSchema.safeParse({
      ...validFixture,
      libraries: { allowed: [], forbidden: [] },
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(
        result.error.issues.some((i) =>
          i.message.includes("libraries.allowed")
        )
      ).toBe(true);
    }
  });

  it("rejects an asset without usage", () => {
    const result = PageSpecSchema.safeParse({
      ...validFixture,
      assets: [{ id: "hero", path: "x.png", type: "image" }],
    });

    expect(result.success).toBe(false);
  });
});