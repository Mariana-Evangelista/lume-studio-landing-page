import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkIntegrations } from "../../../scripts/checks/check-integrations";

async function temporaryRoot(): Promise<string> {
  return mkdtemp(join(tmpdir(), "integrations-"));
}

describe("checkIntegrations without Sanity", () => {
  it("accepts a project with no Sanity artifacts", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects an installed Sanity client when the integration is absent", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: { dependencies: { "@sanity/client": "1.0.0" } },
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_client_unexpected");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a Sanity source tree when the integration is absent", async () => {
    const root = await temporaryRoot();
    try {
      await mkdir(join(root, "src", "sanity"), { recursive: true });
      await writeFile(join(root, "src", "sanity", "client.ts"), "export {};\n");

      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_config_unexpected");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects an enabled integration without the Sanity client", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {
          integrations: {
            sanity: { preview: { mode: "on-demand" } },
          },
        },
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_client_missing");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
