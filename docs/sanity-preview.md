# Sanity draft preview

Status: specification, pending implementation (PR 1 engine, PR 2 generated project).

This document is the canonical contract for editorial preview. `README.md` is the
usage guide; this file is the rule set that agents and maintainers follow.

## 1. Scope

Preview is opt-in and exists only when `integrations.sanity` is present in the
PageSpec. It adds a private, authenticated, on-demand route where an editor sees
unpublished copy rendered with the real components and CSS, while every public
page stays prerendered.

Out of scope: content migration, layout changes, public SEO changes.

## 2. Invariants

1. `astro.config.mjs` keeps `output: "static"`. No project-wide SSR.
2. `integrations.sanity` is the only trigger. Without it: no `@sanity/client`, no
   `src/sanity`, no Sanity config, no Sanity environment variable, no preview or
   admin route, no adapter.
3. Public headers stay intact: `Strict-Transport-Security`,
   `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
   `X-Frame-Options: DENY`. Only a Presentation iframe changes `DENY` to
   `SAMEORIGIN` (or `frame-ancestors 'self'`).
4. `check:security` keeps passing without lowering the bar.
5. Public HTML, canonical, hreflang, `sitemap.xml`, `robots.txt` and client
   JavaScript are identical between a build with Sanity and a build without
   preview.
6. Defaults preserve current behavior: `deployment.mode` is `"static"` and
   `integrations.sanity.preview.mode` is `"off"`.
7. Product code has no comments, no `px`, no extra CSS file, no `set:html` outside
   JSON-LD, no `client:only` for indexable content.

## 3. Rule

```text
SANITY PREVIEW RULE — applies only when integrations.sanity is present.

1. Public pages stay prerendered. Preview is the only on-demand surface.
   - deployment.mode stays "static"; no project-wide SSR.
   - Only the preview route exports prerender = false, and only when
     deployment.adapter is set. The preview route is never in deployment.prerender.
   - Public HTML, canonical/hreflang, sitemap, robots and client JavaScript stay
     byte-identical to a build without preview.

2. The deployment host comes from the PageSpec, never from code.
   - deployment.adapter (node | vercel | netlify | cloudflare) identifies the host
     and selects both the adapter package and the native header configuration.
   - No host name, adapter or platform API may be hardcoded in product code.

3. One copy seam. Pages read visible copy through resolveSiteContent({ preview }).
   - Components never import or query Sanity.
   - src/static-data remains the fallback and the only copy source when Sanity is
     absent or a value is invalid.
   - preview: false resolves published content; preview: true resolves
     perspective "previewsDrafts".

4. Preview access is authenticated and temporary.
   - The authenticated Studio session mints a short-lived preview secret.
   - The server validates it with the read token before rendering drafts.
   - The enable route exchanges the secret for an httpOnly cookie scoped to the
     preview path, then redirects to a clean URL.
   - SANITY_PREVIEW_SECRET is a single-owner fallback only. Never PUBLIC_*, never
     bundled, never committed.
   - The Sanity session cookie is not readable by the site origin; validate the
     preview secret, not the cookie.

5. Preview routes and the editorial surface are private.
   - /preview: noindex, X-Robots-Tag: noindex, Cache-Control: no-store, private.
   - /admin: noindex meta, X-Robots-Tag: noindex, no canonical, no hreflang.
   - Both are excluded from sitemap.xml and never linked from production pages.
   - Neither is disallowed in robots.txt, so the noindex directive stays observable.
   - No analytics or third-party scripts on /preview or /admin.
   - Draft cookies are scoped to /preview and never set on public routes.

6. No preview artifacts without Sanity.
   - Without integrations.sanity: no adapter, preview route, admin Studio route,
     preview dependency, preview env var, draft cookie or preview node in the spec.
   - check-integrations fails when any of these exist without integrations.sanity.
```

Rule placement: `AGENTS.md` (Multi-page and integrations),
`openspec/config.yaml` (`integrations.sanity.rules`),
`.opencode/agents/sanity-integrator.md`, and the README usage section.

## 4. PageSpec contract

Additive only.

```ts
// src/engine/schemas/integrations.ts
preview: z
  .object({
    mode: z.enum(["off", "on-demand", "build"]).default("off"),
    route: z.string().min(1).default("/preview"),
    origin: z.url().optional(),
  })
  .default({ mode: "off", route: "/preview" }),
```

`previewSecretEnv` stays as the single-owner fallback and is documented as such.

`page-spec.schema.json` mirrors the block next to `previewSecretEnv` and documents
`deployment.adapter` as the deployment host.

Refinements in `PageSpecV2Schema`:

| Condition                                        | Result                                         |
| ------------------------------------------------ | ---------------------------------------------- |
| `preview` present without `integrations.sanity`  | error `preview_without_sanity`                 |
| `mode: "on-demand"` without `deployment.adapter` | error `preview_adapter_missing`                |
| `mode: "build"` with `deployment.adapter`        | error `preview_build_with_adapter`             |
| `mode: "build"` without `preview.origin`         | error `preview_origin_missing`                 |
| `preview.route` listed in `deployment.prerender` | error `preview_route_prerendered`              |
| `deployment.mode: "server"` with `on-demand`     | allowed, documented: public stops being static |

`deployment` stays optional with the `static` default, so existing specs remain
valid. The v1 normalizer keeps forcing `mode: "server"` and `adapter: "node"` and
leaves `preview` absent, so migrated projects never emit preview artifacts.

## 5. Flow

```text
Editor authenticated in /admin
  → clicks Preview
  → Studio mints a short-lived secret for that session
  → /preview/enable?sanity-preview-secret=…&sanity-preview-pathname=…
       valid   → cookie httpOnly; Secure; SameSite=Lax; Path=/preview → 302 /preview<path>
       invalid → generic 404 (no echo, no detail)
  → /preview<path> renders with resolveSiteContent({ preview: true })
       perspective "previewsDrafts", same components and CSS
  → Approve → Publish → production build → public
```

The secret is consumed once and exchanged for a cookie. Internal navigation in
preview never carries the secret in the URL.

## 6. Engine changes

| File                                                             | Change                                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------- |
| `src/engine/schemas/integrations.ts`                             | `preview` block; fallback note on `previewSecretEnv`          |
| `src/engine/schemas/page-spec-v2.ts`                             | refinements from section 4                                    |
| `src/engine/schemas/deployment.ts`                               | comment: `adapter` is the deployment host                     |
| `page-spec.schema.json`                                          | `preview` block and `deployment.adapter` description          |
| `src/engine/normalizers/page-spec-v2.ts`                         | keep `preview` absent during migration                        |
| `scripts/checks/check-integrations.ts`                           | new codes (6.1)                                               |
| `scripts/checks/check-security.ts`                               | assert `X-Robots-Tag` on `/preview` and `/admin`              |
| `src/engine/eject/plan.ts`                                       | env, scripts and deployment sections mention preview and host |
| `.opencode/agents/sanity-integrator.md`                          | preview steps and permissions (6.2)                           |
| `AGENTS.md`, `openspec/config.yaml`, `README.md`, `.env.example` | rule and usage guide                                          |
| `tests/engine/**`                                                | schema, normalizer, checks, eject                             |

### 6.1 New `check-integrations` codes

`preview_unexpected`, `admin_unexpected`, `preview_adapter_missing`,
`preview_adapter_package_missing`, `preview_build_with_adapter`,
`preview_origin_missing`, `preview_route_prerendered`, `preview_route_missing`,
`preview_route_indexable`, `admin_route_indexable`,
`preview_secret_public_prefix`.

Because `preview` is nested under `integrations.sanity`, a preview declaration
without Sanity cannot exist structurally. The checks enforce the reverse: no
preview or editorial artifact may exist while Sanity is absent.

### 6.2 Agent permissions

`sanity-integrator.md` currently allows only `src/sanity/**`, `src/lib/sanity/**`,
`sanity.config.*`, `sanity.cli.*`, `src/config/sanity.ts`, and `npm run *`. Add
edit access for `src/pages/preview/**`, `src/pages/admin/**`, `astro.config.mjs`,
`package.json`, `public/_headers`, `src/engine/schemas/**`, `page-spec.schema.json`
and `.env.example`, plus `npm install *`. Keep `.env*` reads denied and
`src/static-data/**` plus `src/components/**` edits denied.

## 7. Generated project changes

| File                                 | Content                                                                                        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `src/sanity/resolve-site-content.ts` | `resolveSiteContent({ preview })`, allowlist, static fallback, server-side warning on fallback |
| `src/pages/preview/enable.ts`        | `prerender = false`, secret validation, cookie, `302`, generic `404`                           |
| `src/pages/preview/[...path].astro`  | `prerender = false`, requires cookie, `noindex`, `no-store`                                    |
| `src/pages/admin/index.astro`        | prerendered shell, Studio as client-only island, `noindex` meta                                |
| `src/layouts/BaseLayout.astro`       | `preview` prop: prefixes internal `href`, banner, no analytics                                 |
| `sanity.config.ts`                   | `presentationTool` with `previewUrl.previewMode.enable = "/preview/enable"`                    |
| `astro.config.mjs`                   | adapter from `deployment.adapter`; `output` stays `"static"`                                   |
| Host header config                   | `/preview/*` and `/admin` with `no-store` and `X-Robots-Tag: noindex`                          |
| `package.json`                       | `preview:build` only for `mode: "build"`                                                       |
| `src/pages/**`                       | replace the `siteContent` import with `await resolveSiteContent(...)`                          |

## 8. Risks and resolutions

| #   | Risk                                       | Resolution                                                                                                                                                                                                                        | Test                                                                                                              |
| --- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| R1  | Preview URL is shareable                   | short TTL; enable route exchanges the secret for an `httpOnly` cookie scoped to `/preview`; `no-store, private`; strict `Referrer-Policy`; `noindex`; no analytics; revoke by deleting secret documents; optional host-level auth | invalid or expired secret returns `404`; no `Set-Cookie` on public routes; `no-store` and `noindex` on `/preview` |
| R2  | Internal links leave preview               | `preview` prop prefixes `href`; cookie keeps drafts; visible banner                                                                                                                                                               | e2e navigation stays under `/preview` and shows draft copy                                                        |
| R3  | Preview flag leaks into production         | `SANITY_PREVIEW=1` only in `preview:build`; resolver guard refuses drafts when the target is `project.baseUrl`; env allowlist                                                                                                     | production build contains no draft copy; guard fails when preview targets production                              |
| R4  | Cookie not scoped                          | `Path=/preview; httpOnly; Secure; SameSite=Lax` and short `Max-Age`                                                                                                                                                               | public response has no `Set-Cookie`; cookie is not sent outside `/preview`                                        |
| R5  | Cold start                                 | accepted and documented; editor-only surface                                                                                                                                                                                      | none (README note)                                                                                                |
| R6  | Eject drops artifacts                      | `eject/plan.ts` and `docs/eject.md` list adapter, routes and env                                                                                                                                                                  | `check:eject-ready`                                                                                               |
| R7  | Silent fallback hides a broken integration | server-side warning; discreet preview banner                                                                                                                                                                                      | unit: invalid value falls back and logs a warning                                                                 |
| R8  | Iframe blocked by CSP                      | `SAMEORIGIN` or `frame-ancestors 'self'` only when Presentation is enabled; otherwise `DENY` stays                                                                                                                                | header assertion per mode                                                                                         |
| R9  | Shared cache serves drafts                 | `Cache-Control: no-store, private` on the route and the host                                                                                                                                                                      | header assertion                                                                                                  |
| R10 | `/admin` is indexable                      | `robots` meta `noindex,nofollow` plus `X-Robots-Tag`; outside the sitemap; no public link; robots.txt does not disallow it                                                                                                        | meta and header assertion; absent from sitemap; no `Disallow: /admin`                                             |
| R11 | Preview artifacts without Sanity           | schema gate and `check-integrations`                                                                                                                                                                                              | `preview_without_sanity` failure                                                                                  |
| R12 | Hardcoded host                             | adapter derived only from `deployment.adapter`; no platform import outside the chosen adapter                                                                                                                                     | `check:imports`                                                                                                   |

## 9. Test matrix

| Layer         | Cases                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema unit   | every error in section 4; `off`/`static` defaults; specs without `deployment` still valid                                                                                                               |
| Resolver unit | static fallback; invalid value falls back and logs; `preview: true` reads drafts; allowlist enforced                                                                                                    |
| Check unit    | codes from 6.1; complete silence in projects without Sanity                                                                                                                                             |
| Integration   | without Sanity no artifacts exist; `on-demand` installs the declared adapter, marks the route `prerender = false` and keeps `/preview` out of the sitemap; `build` has no adapter and requires `origin` |
| E2E           | public routes without `Set-Cookie` and without draft copy; `/preview` with `noindex` and `no-store`; `/admin` with `noindex`; no public link to `/preview`; in-preview navigation                       |
| Invariants    | public HTML identical to a build without preview; no added client JavaScript; public `_headers` unchanged                                                                                               |
| Eject         | ejected project builds with Sanity and keeps `/preview`                                                                                                                                                 |

Tests never change the UI to pass.

## 10. README as a usage guide

Do not rewrite the README. Add a **Draft preview** subsection inside the existing
Sanity section, written as operations:

1. When to use it.
2. How to enable it: `integrations.sanity` plus `deployment.adapter` in
   `page-spec.json`, with a JSON example per host.
3. Environment variables: existing table, with `SANITY_PREVIEW_SECRET` marked as a
   fallback.
4. How to review: open `/admin`, click Preview, what to expect, how to leave.
5. Expected behavior: public stays static; `/preview` and `/admin` are `noindex`;
   internal links stay in preview.
6. Static-only host: use `mode: "build"` with `origin`.
7. Troubleshooting: `404` on preview (expired secret), stale content (static
   fallback), blank panel (iframe or CSP).

Document `preview:build` in Available Scripts only when the script exists.

## 11. Execution order

PR 1, engine only, no behavior change by default:

1. `preview` in `integrations.ts`, refinements in `page-spec-v2.ts`, JSON schema.
2. Fixtures and schema tests.
3. Normalizer keeps `preview` absent.
4. `check-integrations` codes and tests.
5. Agent permissions.
6. Rule in `AGENTS.md`, `openspec/config.yaml`, `.env.example`.
7. `eject/plan.ts` and `docs/eject.md`.

Acceptance: `preview.mode` defaults to `off`; no existing project changes
behavior; engine tests pass.

PR 2, generated project, only when Sanity is explicit:

8. `resolveSiteContent` and the page loader migration.
9. `/preview/enable`, `/preview/[...path]`, `/admin`.
10. `presentationTool` and `previewMode.enable`.
11. Adapter from `deployment.adapter` and host-native headers.
12. `build` mode.
13. README usage subsection and docs.
14. Integration, e2e and public-HTML invariant tests.

## 12. Gates

`lint`, `typecheck`, `build`, `test:unit`, `test:integration`, `test:e2e`,
`check:imports`, `check:security`, `check:code-quality`, `check:eject-ready`,
`format:check`.

Done when public builds with and without Sanity are identical, `/preview` and
`/admin` are private and excluded from the sitemap, no public route sets cookies,
projects without Sanity carry no preview artifacts, the host comes only from the
PageSpec, and the README lets an editor use preview without reading code.

## 13. Verify during implementation

1. Exact minting helper in the installed `@sanity/preview-url-secret` (the
   `sanity-preview-secret` and `sanity-preview-pathname` parameters are confirmed
   in the docs; the Studio helper must be confirmed before coding).
2. Adapter package names for each `deployment.adapter` value.
3. Native header format per host.
4. Astro `security.csp` behavior on the on-demand route.
5. `frame-ancestors` and `X-Frame-Options` only if Presentation is enabled.

## 14. Compatibility and rollback

The design is additive and opt-in. Rollback is setting `preview.mode` back to
`off` and removing the routes; no content is migrated or lost. Projects ejected
before this contract keep working and gain preview only when they adopt the block.

## 15. Reference implementation

The template repository never ships these files: its own PageSpec has no Sanity
integration, and the checks would (correctly) reject them. The workflow generates
them per project when `integrations.sanity` is present.

### Page seam

Every page renders its body through a shared `PageView` component:

```astro
---
import PageView from "../../components/page/PageView.astro";
import { resolveSiteContent } from "../../sanity/resolve-site-content";
import { pageForPath } from "../../static-data/pages";

const siteContent = await resolveSiteContent({ preview: false });
const page = pageForPath("/");
---

<PageView siteContent={siteContent} page={page} preview={false} />
```

`PageView` receives `siteContent`, `page` and `preview`; it owns the layout, the
internal-link prefixing and the unpublished-content banner. Neither the page nor
any section component imports Sanity.

### Resolver

```ts
import { createClient } from "@sanity/client";
import { siteContent as fallback } from "../static-data/site-content";
import type { SiteContent } from "../static-data/types";
import { site } from "../config/site";

const QUERY = `*[_type == "siteCopy"][0]`;

export async function resolveSiteContent({ preview }: { preview: boolean }): Promise<SiteContent> {
  const projectId = import.meta.env.SANITY_PROJECT_ID ?? site.sanity?.projectId;
  const dataset = import.meta.env.SANITY_DATASET ?? site.sanity?.dataset;
  const apiVersion = import.meta.env.SANITY_API_VERSION ?? "2026-01-01";
  const token = import.meta.env.SANITY_READ_TOKEN;

  if (!projectId || !dataset) return fallback;

  try {
    const client = createClient({
      projectId,
      dataset,
      apiVersion,
      token,
      useCdn: !preview,
      perspective: preview ? "previewsDrafts" : "published",
    });
    const document = await client.fetch(QUERY);

    if (!document) {
      console.warn("[sanity] no siteCopy document; using static data");
      return fallback;
    }

    return mergeAllowlisted(fallback, document);
  } catch (error) {
    console.warn("[sanity] request failed; using static data", error);
    return fallback;
  }
}
```

`mergeAllowlisted` validates every Sanity value against `SANITY_ALLOWLIST` and
keeps the static-data value when a field is missing, empty or invalid.

### Enable route

```ts
import type { APIRoute } from "astro";
import { validatePreviewUrl } from "@sanity/preview-url-secret";
import { createClient } from "@sanity/client";

export const prerender = false;

const COOKIE = "sanity-preview";
const ROUTE = "/preview";

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  const url = new URL(request.url);
  const client = createClient({
    projectId: import.meta.env.SANITY_PROJECT_ID,
    dataset: import.meta.env.SANITY_DATASET,
    apiVersion: import.meta.env.SANITY_API_VERSION ?? "2026-01-01",
    token: import.meta.env.SANITY_READ_TOKEN,
  });

  const result = await validatePreviewUrl(client, url.toString());
  if (!result.isValid) return new Response(null, { status: 404 });

  const pathname = url.searchParams.get("sanity-preview-pathname") ?? "/";
  if (pathname.includes("..")) return new Response(null, { status: 400 });

  cookies.set(COOKIE, "1", {
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: "lax",
    path: ROUTE,
    maxAge: 60 * 60,
  });

  return redirect(`${ROUTE}${pathname === "/" ? "" : pathname}`, 302);
};
```

`SANITY_PREVIEW_SECRET` may replace the minted secret only for a single-owner
project; compare it in constant time and never expose it to the browser.

### Preview route

```astro
---
import PageView from "../../components/page/PageView.astro";
import { resolveSiteContent } from "../../sanity/resolve-site-content";
import { pageForPath } from "../../static-data/pages";

export const prerender = false;

if (!Astro.cookies.has("sanity-preview")) {
  return Astro.redirect("/404");
}

Astro.response.headers.set("Cache-Control", "no-store, private");
Astro.response.headers.set("X-Robots-Tag", "noindex");

const route = Astro.url.pathname.replace(/^\/preview/, "") || "/";
const siteContent = await resolveSiteContent({ preview: true });
const page = pageForPath(route);
---

<PageView siteContent={siteContent} page={page} preview />
```

A missing page renders the localized 404 with the same private headers.

### Editorial route

`src/pages/admin/index.astro` is prerendered, mounts the Studio as a client-only
island and emits `<meta name="robots" content="noindex, nofollow">`. It has no
canonical, no hreflang, no analytics and no site layout.

### Adapter and headers

```js
import vercel from "@astrojs/vercel";

export default defineConfig({
  output: "static",
  adapter: vercel(),
  // ...
});
```

Only `src/pages/preview/**` sets `prerender = false`.

`public/_headers` (Netlify and other static hosts):

```text
/preview/*
  Cache-Control: no-store, private
  X-Robots-Tag: noindex

/admin
  Cache-Control: no-store, private
  X-Robots-Tag: noindex
```

Vercel uses the equivalent `headers` array in `vercel.json`; Cloudflare uses
`public/_routes.json` plus response headers in the function. The shape follows
`deployment.adapter` and is never hardcoded.

### Build mode

```json
{
  "scripts": {
    "preview:build": "cross-env SANITY_PREVIEW=1 astro build"
  }
}
```

`preview.origin` must differ from `project.baseUrl`; the schema rejects a spec
where drafts could be published to production. Deploy the output of
`preview:build` to the preview origin only.

## 16. Verification

- `npm run check:integrations` fails when preview artifacts exist without
  Sanity, when the adapter package for `deployment.adapter` is missing, when the
  preview route is prerendered or indexable, or when `/admin` lacks `noindex`.
- `npm run check:security` fails when a built `/preview` or `/admin` page lacks a
  `noindex` robots directive.
- Public HTML stays identical to a build without preview; no client JavaScript is
  added to public routes.
