import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkSecurity } from "../../../../scripts/checks/check-security";

const HEADERS = `/*
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Frame-Options: DENY
  Cache-Control: no-cache

/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/fonts/*
  Cache-Control: public, max-age=604800
`;

function html(csp: string): string {
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${csp}"></head><body></body></html>`;
}

async function fixture(options: { csp?: string; headers?: string } = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "security-check-"));
  await mkdir(join(root, "dist"), { recursive: true });
  await mkdir(join(root, "public"), { recursive: true });
  await writeFile(
    join(root, "dist", "index.html"),
    html(options.csp ?? "default-src 'self'; object-src 'none'"),
  );
  if (options.headers !== "") {
    await writeFile(join(root, "public", "_headers"), options.headers ?? HEADERS);
  }
  return root;
}



describe("checkSecurity", () => {
  it("accepts CSP meta and the static host headers", async () => {
    const root = await fixture();
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects unsafe-inline", async () => {
    const root = await fixture({ csp: "default-src 'self'; object-src 'none'; script-src 'unsafe-inline'" });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "csp_unsafe_inline")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires the security headers file", async () => {
    const root = await fixture({ headers: "" });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "headers_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires immutable hashed-asset caching", async () => {
    const root = await fixture({ headers: HEADERS.replace("public, max-age=31536000, immutable", "public, max-age=60") });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "cache_hashed_assets")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports missing built HTML", async () => {
    const root = await mkdtemp(join(tmpdir(), "security-check-empty-"));
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "html_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
