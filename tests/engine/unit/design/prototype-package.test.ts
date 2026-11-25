import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validatePrototypePackage } from "../../../../scripts/design/prototype-package";

const FIXTURE = join(__dirname, "../../fixtures/prototype");

async function makePackage(options: { copy?: boolean; report?: boolean; screenshots?: boolean }): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "prototype-package-"));
  await writeFile(join(root, "index.html"), "<!doctype html><h1>Prototype</h1>");
  if (options.copy !== false) {
    await writeFile(join(root, "copy.json"), JSON.stringify({ hero: { headline: "Hello" } }));
  }
  if (options.report) {
    await writeFile(join(root, "design-report.json"), JSON.stringify({ qualityGateResult: "pass" }));
  } else if (options.report === false) {
    await writeFile(join(root, "design-report.json"), JSON.stringify({ qualityGateResult: "fail" }));
  }
  if (options.screenshots !== false) {
    await mkdir(join(root, "screenshots"), { recursive: true });
    await writeFile(join(root, "screenshots", "home--desktop.png"), "");
  }
  return root;
}

describe("validatePrototypePackage", () => {
  it("accepts the prototype fixture", async () => {
    const result = validatePrototypePackage(FIXTURE);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.copy?.nav).toBeDefined();
    expect(result.report?.qualityGateResult).toBe("pass");
  });

  it("requires the root index.html entry", async () => {
    const root = await makePackage({ screenshots: true });
    try {
      await rm(join(root, "index.html"));

      const result = validatePrototypePackage(root);

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "entry_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a package that nests the entry in a subdirectory", async () => {
    const root = await mkdtemp(join(tmpdir(), "prototype-package-nested-"));
    try {
      await mkdir(join(root, "nested"), { recursive: true });
      await writeFile(join(root, "nested", "index.html"), "<!doctype html><h1>Prototype</h1>");
      await writeFile(join(root, "copy.json"), JSON.stringify({ hero: { headline: "Hello" } }));
      await mkdir(join(root, "screenshots"), { recursive: true });
      await writeFile(join(root, "screenshots", "home--desktop.png"), "");

      const result = validatePrototypePackage(root);

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "entry_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports a missing copy file", async () => {
    const root = await makePackage({ copy: false, screenshots: true });
    try {
      const result = validatePrototypePackage(root);

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "copy_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats a missing design report as a warning", async () => {
    const root = await makePackage({ screenshots: true });
    try {
      const result = validatePrototypePackage(root);

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.warnings.some((warning) => warning.includes("design-report.json is optional"))).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("blocks a failed design quality gate", async () => {
    const root = await makePackage({ report: false, screenshots: true });
    try {
      const result = validatePrototypePackage(root);

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "design_quality_gate_failed")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports copy_locale_missing when a locale object is absent", async () => {
    const root = await makePackage({ screenshots: true });
    try {
      await writeFile(
        join(root, "copy.json"),
        JSON.stringify({ en: { hero: { headline: "Hello" } } }),
      );

      const result = validatePrototypePackage(root, {
        locales: ["en", "pt-br"],
        defaultLocale: "en",
      });

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(
        result.errors.some(
          (error) =>
            error.code === "copy_locale_missing" && error.path === "copy.json.pt-br",
        ),
      ).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("warns when multi-locale copy is shared", async () => {
    const root = await makePackage({ screenshots: true });
    try {
      const result = validatePrototypePackage(root, {
        locales: ["en", "pt-br"],
        defaultLocale: "en",
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(
        result.warnings.some((warning) => warning.includes("no per-locale keys")),
      ).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("allows a missing root when requested", async () => {
    const result = validatePrototypePackage(join(tmpdir(), "missing-prototype-package"), {
      allowMissingRoot: true,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.warnings.some((warning) => warning.includes("skipping prototype validation"))).toBe(true);
  });

  it("allows missing screenshots when they are not required", async () => {
    const root = await makePackage({ screenshots: false });
    try {
      const result = validatePrototypePackage(root, { requireScreenshots: false });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.warnings.some((warning) => warning.includes("screenshots"))).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
