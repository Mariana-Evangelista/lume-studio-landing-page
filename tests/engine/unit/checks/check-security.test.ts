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

/admin
  Cache-Control: no-store
  X-Robots-Tag: noindex
`;

const ADMIN_CSP =
  "default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.sanity.io wss://api.sanity.io; img-src 'self' data: https://cdn.sanity.io; script-src 'self' https://cdn.sanity.io";

function html(csp: string, robots?: string): string {
  const robotsMeta = robots ? `<meta name="robots" content="${robots}">` : "";
  return `<!doctype html><html><head>${robotsMeta}<meta http-equiv="Content-Security-Policy" content="${csp}"></head><body></body></html>`;
}

async function fixture(
  options: {
    csp?: string;
    adminCsp?: string;
    headers?: string;
    robots?: string;
    privateRoutes?: boolean;
    layout?: "dist" | "client";
  } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "security-check-"));
  const built = options.layout === "client" ? join(root, "dist", "client") : join(root, "dist");
  await mkdir(built, { recursive: true });
  await mkdir(join(root, "public"), { recursive: true });
  await writeFile(
    join(built, "index.html"),
    html(options.csp ?? "default-src 'self'; object-src 'none'"),
  );
  if (options.privateRoutes) {
    await mkdir(join(built, "preview"), { recursive: true });
    await mkdir(join(built, "admin"), { recursive: true });
    await writeFile(
      join(built, "preview", "index.html"),
      html("default-src 'self'; object-src 'none'", options.robots),
    );
    await writeFile(
      join(built, "admin", "index.html"),
      html(options.adminCsp ?? ADMIN_CSP, options.robots),
    );
  }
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
    const root = await fixture({
      csp: "default-src 'self'; object-src 'none'; script-src 'unsafe-inline'",
    });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "csp_unsafe_inline")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects inline styles on public pages", async () => {
    const root = await fixture({
      csp: "default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'",
    });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "csp_unsafe_inline")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires Sanity origins on the editorial CSP", async () => {
    const root = await fixture({
      privateRoutes: true,
      robots: "noindex",
      adminCsp: "default-src 'self'; object-src 'none'; style-src 'unsafe-inline'",
    });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "csp_admin_sanity")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires no-store and noindex headers for the editorial route", async () => {
    const root = await fixture({
      privateRoutes: true,
      robots: "noindex",
      headers: HEADERS.replace(
        /\n\/admin\n\s{2}Cache-Control: no-store\n\s{2}X-Robots-Tag: noindex\n/,
        "",
      ),
    });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "admin_headers_missing")).toBe(true);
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
    const root = await fixture({
      headers: HEADERS.replace("public, max-age=31536000, immutable", "public, max-age=60"),
    });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "cache_hashed_assets")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects indexable preview and editorial routes", async () => {
    const root = await fixture({ privateRoutes: true });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "private_route_indexable")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts private routes with a noindex directive", async () => {
    const root = await fixture({ privateRoutes: true, robots: "noindex, nofollow" });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a hybrid build under dist/client", async () => {
    const root = await fixture({
      layout: "client",
      privateRoutes: true,
      robots: "noindex, nofollow",
    });
    try {
      const result = await checkSecurity({ root });
      expect(result.success).toBe(true);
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
