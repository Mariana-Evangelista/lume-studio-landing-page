import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { site } from "../../src/config/site";
import { GET, handlePreviewEnable } from "../../src/pages/preview/enable";
import { PREVIEW_COOKIE_NAME, buildPreviewCookie } from "../../src/sanity/preview/cookie";
import { isPreviewRequestAllowed } from "../../src/sanity/preview/host";
import { prefixPreviewLinks } from "../../src/sanity/preview/links";
import { resolvePreviewPathname, resolveStudioPreviewPath } from "../../src/sanity/preview/path";
import { previewHistoryUrl } from "../../src/sanity/preview/history";
import { previewMediaSrc } from "../../src/sanity/preview/media-src";
import { resolvePreviewPerspective } from "../../src/sanity/preview/perspective";
import { isValidPreviewSecret, isPreviewSecretMatch } from "../../src/sanity/preview/secret";
import {
  PREVIEW_SESSION_TTL_MS,
  createPreviewSession,
  verifyPreviewSession,
} from "../../src/sanity/preview/session";
import { indexPageCopy } from "../../src/static-data";

test.describe.configure({ mode: "serial" });

const FIXTURE_SECRET = "fixture-preview-secret";
const originalSecret = process.env.SANITY_PREVIEW_SECRET;

type PreviewRouteContext = Parameters<typeof GET>[0];

function createRouteContext(url: string): PreviewRouteContext {
  return { request: new Request(url) } as unknown as PreviewRouteContext;
}

function enableUrl(params: Record<string, string>): string {
  const url = new URL("http://localhost:4321/preview/enable");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

test.beforeEach(() => {
  process.env.SANITY_PREVIEW_SECRET = FIXTURE_SECRET;
});

test.afterAll(() => {
  if (originalSecret === undefined) {
    delete process.env.SANITY_PREVIEW_SECRET;
    return;
  }

  process.env.SANITY_PREVIEW_SECRET = originalSecret;
});

test.describe("preview secret and session", () => {
  test("validates the preview secret with fixture values", () => {
    expect(isValidPreviewSecret(FIXTURE_SECRET)).toBe(true);
    expect(isValidPreviewSecret("wrong-fixture-secret")).toBe(false);
    expect(isValidPreviewSecret(null)).toBe(false);
    expect(isPreviewSecretMatch(FIXTURE_SECRET, FIXTURE_SECRET)).toBe(true);
    expect(isPreviewSecretMatch(FIXTURE_SECRET, "wrong-fixture-secret")).toBe(false);
  });

  test("creates a signed session and rejects tampered or expired tokens", () => {
    const token = createPreviewSession(FIXTURE_SECRET);
    expect(verifyPreviewSession(token, FIXTURE_SECRET)).toBe(true);
    expect(verifyPreviewSession(token, "wrong-fixture-secret")).toBe(false);

    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(verifyPreviewSession(tampered, FIXTURE_SECRET)).toBe(false);

    const expired = createPreviewSession(
      FIXTURE_SECRET,
      Date.now() - PREVIEW_SESSION_TTL_MS - 1_000,
    );
    expect(verifyPreviewSession(expired, FIXTURE_SECRET)).toBe(false);
  });

  test("scopes the cookie to the preview path without the raw secret", () => {
    const token = createPreviewSession(FIXTURE_SECRET);
    const cookie = buildPreviewCookie(token);

    expect(cookie).toContain(`${PREVIEW_COOKIE_NAME}=`);
    expect(cookie).toContain("Path=/preview");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain(FIXTURE_SECRET);
  });

  test("omits Secure on HTTP so localhost can store the cookie", () => {
    const token = createPreviewSession(FIXTURE_SECRET);
    const cookie = buildPreviewCookie(token, false);

    expect(cookie).not.toContain("Secure");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Path=/preview");
  });
});

test.describe("preview paths and hosts", () => {
  test("prefixes internal preview links only", () => {
    const externalHref = "https://example.com/classes";
    const content = prefixPreviewLinks({
      ...indexPageCopy,
      header: {
        ...indexPageCopy.header,
        links: [
          { label: "Fixture internal", href: "/classes" },
          { label: "Fixture anchor", href: "#classes" },
          { label: "Fixture external", href: externalHref },
        ],
      },
    });

    expect(content.header.links[0].href).toBe("/preview/classes");
    expect(content.header.links[1].href).toBe("#classes");
    expect(content.header.links[2].href).toBe(externalHref);
  });

  test("normalizes preview pathnames and rejects unsafe targets", () => {
    const protocolRelative = ["", "", new URL(site.url).host].join("/");
    expect(resolvePreviewPathname("/about")).toBe("/preview/about");
    expect(resolvePreviewPathname("/")).toBe("/preview");
    expect(resolvePreviewPathname("/preview/faq")).toBe("/preview/faq");
    expect(resolvePreviewPathname(site.url)).toBeNull();
    expect(resolvePreviewPathname(protocolRelative)).toBeNull();
    expect(resolvePreviewPathname(null)).toBeNull();
  });

  test("prefixes Studio preview paths and preserves query and hash", () => {
    expect(resolveStudioPreviewPath("/")).toBe("/preview");
    expect(resolveStudioPreviewPath("/faq")).toBe("/preview/faq");
    expect(resolveStudioPreviewPath("/preview/faq")).toBe("/preview/faq");
    expect(resolveStudioPreviewPath("/faq?x=1#section")).toBe("/preview/faq?x=1#section");
    expect(resolveStudioPreviewPath(site.url)).toBeNull();
  });

  test("allows the static preview secret only outside the production origin", () => {
    expect(isPreviewRequestAllowed("http://localhost:4321/preview")).toBe(true);
    expect(isPreviewRequestAllowed(`${site.url}/preview`)).toBe(false);
  });
});

test.describe("preview enable route", () => {
  test("exchanges a valid secret for a preview cookie and redirect", async () => {
    const response = await GET(
      createRouteContext(
        enableUrl({
          "sanity-preview-secret": FIXTURE_SECRET,
          "sanity-preview-pathname": "/faq",
        }),
      ),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/preview/faq");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex");

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${PREVIEW_COOKIE_NAME}=`);
    expect(cookie).toContain("Path=/preview");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain(FIXTURE_SECRET);
  });

  test("sets Secure on an HTTPS enable request", async () => {
    const url = new URL("https://preview.example.test/preview/enable");
    url.searchParams.set("sanity-preview-secret", FIXTURE_SECRET);
    url.searchParams.set("sanity-preview-pathname", "/faq");

    const response = await handlePreviewEnable(new Request(url), {
      sessionSecret: FIXTURE_SECRET,
      validateStudioUrl: async () => ({ isValid: false }),
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("set-cookie") ?? "").toContain("Secure");
  });

  test("accepts a Studio-minted preview secret", async () => {
    const response = await handlePreviewEnable(
      createRouteContext(
        enableUrl({
          "sanity-preview-secret": "studio-minted-secret",
          "sanity-preview-pathname": "/faq",
        }),
      ).request,
      {
        sessionSecret: FIXTURE_SECRET,
        validateStudioUrl: async () => ({ isValid: true, redirectTo: "/faq" }),
      },
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/preview/faq");
    expect(response.headers.get("set-cookie") ?? "").toContain(`${PREVIEW_COOKIE_NAME}=`);
  });

  test("rejects a Studio secret that fails validation", async () => {
    const response = await handlePreviewEnable(
      createRouteContext(
        enableUrl({
          "sanity-preview-secret": "studio-minted-secret",
          "sanity-preview-pathname": "/faq",
        }),
      ).request,
      {
        sessionSecret: FIXTURE_SECRET,
        validateStudioUrl: async () => ({ isValid: false }),
      },
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("rejects an invalid secret with a generic 404", async () => {
    const response = await GET(
      createRouteContext(
        enableUrl({
          "sanity-preview-secret": "wrong-fixture-secret",
          "sanity-preview-pathname": "/faq",
        }),
      ),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await response.text()).toBe("");
  });

  test("rejects a missing secret or pathname", async () => {
    const missingSecret = await GET(
      createRouteContext(enableUrl({ "sanity-preview-pathname": "/faq" })),
    );
    const missingPathname = await GET(
      createRouteContext(enableUrl({ "sanity-preview-secret": FIXTURE_SECRET })),
    );

    expect(missingSecret.status).toBe(404);
    expect(missingPathname.status).toBe(404);
  });

  test("rejects the static preview secret on the production origin", async () => {
    const productionUrl = new URL("/preview/enable", `${site.url}/`);
    productionUrl.searchParams.set("sanity-preview-secret", FIXTURE_SECRET);
    productionUrl.searchParams.set("sanity-preview-pathname", "/faq");

    const response = await handlePreviewEnable(
      createRouteContext(productionUrl.toString()).request,
      {
        sessionSecret: FIXTURE_SECRET,
        validateStudioUrl: async () => ({ isValid: false }),
      },
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("accepts a Studio-minted preview on the production origin", async () => {
    const productionUrl = new URL("/preview/enable", `${site.url}/`);
    productionUrl.searchParams.set("sanity-preview-secret", "studio-minted-secret");
    productionUrl.searchParams.set("sanity-preview-pathname", "/faq");

    const response = await handlePreviewEnable(
      createRouteContext(productionUrl.toString()).request,
      {
        sessionSecret: FIXTURE_SECRET,
        validateStudioUrl: async () => ({ isValid: true, redirectTo: "/faq" }),
      },
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/preview/faq");
    expect(response.headers.get("set-cookie") ?? "").toContain(`${PREVIEW_COOKIE_NAME}=`);
  });
});

test.describe("preview live editing", () => {
  test("refreshes the preview in place without reloading the page", async () => {
    const source = await readFile("src/sanity/preview/VisualEditing.tsx", "utf8");

    expect(source).toContain("@sanity/astro/visual-editing/component");
    expect(source).toContain('experimental_refreshStrategy: "in-place"');
    expect(source).not.toContain("@sanity/visual-editing/react");
  });

  test("keeps public pages free of preview editing", async () => {
    const source = await readFile("src/pages/index.astro", "utf8");

    expect(source).not.toContain("sanity/preview");
    expect(source).not.toContain("visual-editing");
  });

  test("reveals content inserted by an in-place refresh", async () => {
    const source = await readFile("src/sanity/preview/VisualEditing.tsx", "utf8");

    expect(source).toContain("startPreviewLiveReveal");
  });

  test("restores reveal classes stripped by the morph", async () => {
    const source = await readFile("src/sanity/preview/live-reveal.ts", "utf8");

    expect(source).toContain('attributeFilter: ["class"]');
    expect(source).toContain('record.type === "attributes"');
  });

  test("follows the Studio perspective through a cookie", async () => {
    const source = await readFile("src/sanity/preview/VisualEditing.tsx", "utf8");

    expect(source).toContain("onPerspectiveChange");
    expect(source).toContain("writePreviewPerspectiveCookie");
  });

  test("maps only the published perspective to published content", () => {
    expect(resolvePreviewPerspective("published")).toBe("published");
    expect(resolvePreviewPerspective("drafts")).toBe("drafts");
    expect(resolvePreviewPerspective(undefined)).toBe("drafts");
  });

  test("keeps anchor navigation in place", async () => {
    const history = await readFile("src/sanity/preview/history.ts", "utf8");
    const anchors = await readFile("src/sanity/preview/anchor-navigation.ts", "utf8");
    const visual = await readFile("src/sanity/preview/VisualEditing.tsx", "utf8");

    expect(previewHistoryUrl({ pathname: "/preview", search: "?x=1" })).toBe("/preview?x=1");
    expect(history).toContain("previewHistoryUrl");
    expect(anchors).toContain("scrollIntoView");
    expect(visual).toContain("createPreviewHistoryAdapter");
    expect(visual).toContain("startPreviewAnchorNavigation");
  });

  test("updates preview images from the live document query", async () => {
    const image = await readFile("src/components/ui/SiteImage.astro", "utf8");
    const media = await readFile("src/sanity/preview/live-media.tsx", "utf8");
    const mediaSrc = await readFile("src/sanity/preview/media-src.ts", "utf8");

    expect(previewMediaSrc("aboutClasses.private", "image-abc-1200x900-webp")).toBe(
      "/preview/media/aboutClasses.private?v=image-abc-1200x900-webp",
    );
    expect(image).toContain("data-preview-media-slot");
    expect(media).toContain("usePresentationQuery");
    expect(mediaSrc).toContain("?v=");
  });
});
