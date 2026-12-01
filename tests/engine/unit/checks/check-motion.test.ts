import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkMotion } from "../../../../scripts/checks/check-motion";

type Manifest = {
  sections: Array<{
    id: string;
    animations: Array<Record<string, unknown>>;
  }>;
};

async function fixture(
  options: {
    manifest?: Manifest;
    html?: string;
    css?: string;
  } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "motion-check-"));
  await mkdir(join(root, ".workflow", "design-manifests"), { recursive: true });
  await mkdir(join(root, "dist", "_astro"), { recursive: true });

  const manifest =
    options.manifest ??
    ({
      sections: [
        {
          id: "hero",
          animations: [{ name: "hero-in", target: "hero", kind: "keyframes" }],
        },
      ],
    } satisfies Manifest);

  await writeFile(
    join(root, ".workflow", "design-manifests", "index.json"),
    JSON.stringify(manifest),
  );
  await writeFile(
    join(root, "dist", "index.html"),
    options.html ?? `<section data-section="hero"></section>`,
  );
  await writeFile(
    join(root, "dist", "_astro", "site.css"),
    options.css ??
      `@keyframes hero-in { from { opacity: 0 } to { opacity: 1 } }\n[data-section="hero"] p { animation: hero-in 900ms ease both; } @media (prefers-reduced-motion: reduce) { * { animation: none } }`,
  );

  return root;
}

describe("checkMotion", () => {
  it("accepts declared keyframes present in the built CSS", async () => {
    const root = await fixture();
    try {
      expect((await checkMotion({ root })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects keyframes that no selector applies", async () => {
    const root = await fixture({
      css: "@keyframes hero-in { from { opacity: 0 } to { opacity: 1 } } @media (prefers-reduced-motion: reduce) { * { animation: none } }",
    });

    const result = await checkMotion({ root });

    expect(result.success).toBe(false);
    if (result.success) throw new Error("Expected the motion check to fail.");
    expect(result.errors.map((error) => error.code)).toContain("motion_animation_missing");
  });

  it("warns when the manifest declares no animations", async () => {
    const root = await fixture({ manifest: { sections: [{ id: "hero", animations: [] }] } });
    try {
      const result = await checkMotion({ root });
      expect(result.success).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails when the design manifest is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "motion-check-empty-"));
    try {
      const result = await checkMotion({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "manifest_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires reveal markers and the motion gate", async () => {
    const root = await fixture({
      manifest: {
        sections: [
          {
            id: "hero",
            animations: [{ name: "reveal", target: "hero", kind: "reveal" }],
          },
        ],
      },
      html: `<section data-section="hero"></section>`,
      css: `@media (prefers-reduced-motion: reduce) { * { transition: none } }`,
    });
    try {
      const result = await checkMotion({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "motion_marker_missing")).toBe(true);
      expect(result.errors.some((error) => error.code === "motion_no_js_fallback_missing")).toBe(
        true,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires a reduced motion rule", async () => {
    const root = await fixture({
      css: `@keyframes hero-in { from { opacity: 0 } to { opacity: 1 } }`,
    });
    try {
      const result = await checkMotion({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "motion_reduced_motion_missing")).toBe(
        true,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("scopes the check to one section", async () => {
    const root = await fixture({
      manifest: {
        sections: [
          {
            id: "hero",
            animations: [{ name: "hero-in", target: "hero", kind: "keyframes" }],
          },
          {
            id: "gallery",
            animations: [{ name: "gallery-reveal", target: "gallery", kind: "reveal" }],
          },
        ],
      },
    });
    try {
      expect((await checkMotion({ root, sectionId: "hero" })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails when the requested section is absent", async () => {
    const root = await fixture();
    try {
      const result = await checkMotion({ root, sectionId: "missing" });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "motion_section_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
