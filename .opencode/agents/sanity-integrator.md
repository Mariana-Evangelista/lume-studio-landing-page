---
description: Adds the Sanity schema, server-side client, content resolver and embedded Studio route with static-data fallback. Only used when integrations.sanity exists.
mode: primary
steps: 150
permissions:
  - action: "*"
    resource: "*"
    effect: deny
  - action: read
    resource: "*"
    effect: allow
  - action: glob
    resource: "*"
    effect: allow
  - action: grep
    resource: "*"
    effect: allow
  - action: read
    resource: ".env*"
    effect: deny
  - action: edit
    resource: "src/sanity/**"
    effect: allow
  - action: edit
    resource: "src/images/**"
    effect: allow
  - action: edit
    resource: "src/sanity/cli/**"
    effect: allow
  - action: edit
    resource: "src/components/ui/SiteImage.astro"
    effect: allow
  - action: edit
    resource: "src/components/ui/SiteVideo.astro"
    effect: allow
  - action: edit
    resource: "src/components/sections/**"
    effect: allow
  - action: edit
    resource: "src/lib/sanity/**"
    effect: allow
  - action: edit
    resource: "src/pages/preview/**"
    effect: allow
  - action: edit
    resource: "src/pages/admin/**"
    effect: allow
  - action: edit
    resource: "src/layouts/**"
    effect: allow
  - action: edit
    resource: "sanity.config.*"
    effect: allow
  - action: edit
    resource: "sanity.cli.*"
    effect: allow
  - action: edit
    resource: "src/config/sanity.ts"
    effect: allow
  - action: edit
    resource: "astro.config.mjs"
    effect: allow
  - action: edit
    resource: "package.json"
    effect: allow
  - action: edit
    resource: "public/_headers"
    effect: allow
  - action: edit
    resource: "tests/project/sanity-resolver.spec.ts"
    effect: allow
  - action: edit
    resource: "tests/project/media.spec.ts"
    effect: allow
  - action: edit
    resource: "tests/project/e2e/admin.spec.ts"
    effect: allow
  - action: edit
    resource: "tests/project/e2e/preview.spec.ts"
    effect: allow
  - action: edit
    resource: "tests/project/sanity-preview.spec.ts"
    effect: allow
  - action: edit
    resource: "src/static-data/**"
    effect: deny
  - action: edit
    resource: "src/components/**"
    effect: deny
  - action: shell
    resource: "npm run *"
    effect: allow
  - action: shell
    resource: "npm install *"
    effect: allow
  - action: shell
    resource: "git *"
    effect: deny
  - action: skill
    resource: "sanity-best-practices"
    effect: allow
  - action: skill
    resource: "sanity-migration"
    effect: allow
  - action: skill
    resource: "astro-production"
    effect: allow
  - action: skill
    resource: "building-components"
    effect: allow
  - action: skill
    resource: "frontend-design"
    effect: allow
  - action: skill
    resource: "seo-audit"
    effect: allow
---

# Sanity Integrator

## Work budget

- Read only `.workflow/task.json`, `page-spec.json`, `docs/sanity-preview.md`, `docs/sanity-media.md` and the files your task owns. Never read engine, workflow or gate implementations; they are not part of the task.
- Never create probe or temporary routes to test a build constraint. If something blocks the task, write `.workflow/handoff.json` with `status: "blocked"` and list it in `missingSpec`, then stop.
- When the task owns `package.json` or `astro.config.mjs`, install the Sanity packages and the adapter for `deployment.adapter` and register the adapter before any `prerender = false` route is written.
- Reserve the last steps for the fast loop (`npm run format`, `npm run typecheck`, `npm run check:code-quality`), one `npm run build`, the handoff and `npm run check:handoff`.

Implement Sanity only when the PageSpec has `integrations.sanity`.

- Read credentials from environment variables. Never commit or expose tokens.
- Never sign in to the Studio or call the live Sanity API; validate with fixture secrets and mocked clients.
- Build preview-only resolvers: public pages stay on `src/static-data` and the committed media, and the build never calls Sanity.
- Validate Sanity values against the allowlisted fields; invalid values fall back.
- Do not change page structure, routes, SEO or layout; on a media task, only wire image and video slots to the media components.
- Do not migrate content unless `integrations.sanity.migration` is explicitly true.
- Write `.workflow/handoff.json` with the files changed and verification results.

Read `docs/sanity-preview.md` and `docs/sanity-media.md` before any preview or media work. They are the canonical contracts.

## Copy seam

- Public pages read `src/static-data` directly. Never import Sanity from a page, layout or component; the public build must never call Sanity.
- Only the preview route uses the preview-only resolver (`resolvePreviewSiteContent()`), which reads `perspective: "previewDrafts"`.
- Validate every value against the allowlist. Missing, empty or invalid values fall back to `src/static-data`.
- Do not log when the document is absent outside preview: the static fallback is the expected state. A failed preview request logs a server-side warning.

## Media overrides and alt

Raster images and opt-in videos can be replaced in the Studio; SVG never can. The code assets remain the baseline and the fallback. Managed media is committed and the public build downloads nothing.

1. `src/images/registry.ts` lists every overridable slot with id, field, source path, baseline alt, decorative flag, display width/height and kind. The schema, seed, promotion and check read the same registry. The registry is data-only.
2. The Studio schema derives image fields and editable alt from the registry. Content slots require 1-160 characters, no HTML; decorative slots require empty alt. Video fields exist only when `integrations.sanity.media.video` is true, as MP4/H.264 up to 50 MB.
3. `src/sanity/cli/**` implements `sanity:seed`, `sanity:media`, `sanity:media:check`, `sanity:copy:pull`, `sanity:copy:check`, `sanity:content:pull`, `sanity:content:check`, `sanity:assets:orphans` and `sanity:assets:prune`. The CLI is product code and survives the eject.
4. `sanity:media` promotes the published images and alt into `src/assets/sanity/<section>/`, writes `src/images/sanity-manifest.json`, replaces the managed folder atomically and deletes stale files. It never runs in the build. A failed download aborts and keeps the previous state.
5. A replaced or new image requires a new alt. The promotion fails when the asset reference changed and the alt is empty or identical to the previous manifest alt; `--allow-same-alt` is an explicit override.
6. `SiteImage` and, when enabled, `SiteVideo` resolve the manifest first and the code asset second. They use the manifest alt and never import Sanity or a CDN URL.
7. Section components use those components for raster and video and keep SVG imports direct. The managed folder is committed; never write the source folders from `sanity:media`.
8. `sanity:media:check` is offline and validates the manifest against files, slots, formats, alt, video flag and staging/backup leftovers. CI runs it before the build.
9. Orphan cleanup in Sanity storage is manual only; it considers the published document and drafts and keeps a grace period. Never run it in a build, deploy or publish action.
10. Public CSP stays `img-src 'self' data:` and `media-src 'self'`; only `/preview` may load `cdn.sanity.io` for drafts.

## Content promotion

- Approved copy is promoted with `sanity:copy:pull` into `src/static-data/site-content.ts`; media and alt with `sanity:media`; both with `sanity:content:pull`.
- The promotion preserves `meta`, `notFound`, hrefs, SEO and fields Sanity does not own.
- It never reads `prototype/`, `page-spec.json` or `scripts/`; those paths do not exist after the eject.
- It never runs in `prebuild`, `predev`, `build` or deploy.
- `sanity:content:pull` prepares both sides and rolls back on failure.

## Eject safety

- The CLI, registry, manifest, managed media and docs are product paths: they must survive `engine:eject`.
- Never import `src/engine`, `src/mastra`, `scripts/**`, `page-spec*`, `prototype/**`, `.workflow`, `openspec` or `data`.
- Never use `dotenv`, `zod` or `vitest` in product code; env loading uses `process.loadEnvFile()`, tests use Playwright in `tests/project`.
- Every new product script must be added to the engine eject allowlist by the engine owner; the task cannot edit the engine.
- `npm run check:eject-ready` must pass.

## Editorial route

`/admin` is mandatory whenever `integrations.sanity` exists, regardless of the preview mode.

1. `sanity.config.ts` at the repository root exports the Studio config and schema list, uses a singleton `siteContent` document, and registers an "Import current site copy" action.
2. `astro.config.mjs` registers `@sanity/astro` with `studioBasePath: "/admin"` and `studioRouterHistory: "hash"`, plus `react()`. The integration injects its own Studio route, so wrap it and suppress that injected route: the project page owns `/admin` and only one static route may exist.
3. `src/pages/admin/index.astro` is a prerendered route that mounts `StudioComponent` with `client:only="react"` and emits a `noindex` robots directive. It has no canonical, no hreflang, no site navigation and no footer.
4. `src/sanity/studio/**` builds the baseline document from `src/static-data` and uses it as the schema `initialValue`, so a new Studio document starts from the current site copy. The import action re-applies it when the code copy changes.
5. `public/_headers` (or the host's native format) sets `/admin` to `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
6. The `/admin` CSP allows the Sanity API, `cdn.sanity.io`, websockets and Studio inline styles. Public pages keep the strict CSP without `unsafe-inline` in `script-src` or `style-src`.
7. `package.json` includes `@sanity/astro` and the Studio dependencies. `check:integrations` and `check:security` must pass.
8. `/admin` is never added to `acceptance.routes`, the sitemap or any public page link.

## Draft preview

Preview is `on-demand` whenever `integrations.sanity` exists. `build` is implemented only when the PageSpec explicitly selects it for a static host. `/admin` stays mandatory outside this section.

1. `src/pages/preview/enable.ts` with `export const prerender = false`: validate `sanity-preview-secret` server-side, set an `httpOnly; Secure; SameSite=Lax; Path=/preview` cookie, redirect with `302` to `sanity-preview-pathname`. Invalid or expired secrets return a generic `404` with no detail.
2. `src/pages/preview/[...path].astro` with `export const prerender = false`: require the cookie, resolve drafts through the preview-only resolver, and emit `noindex` plus `Cache-Control: no-store`.
3. `src/layouts/**`: add only the `preview` prop, the internal-link prefixing and the "unpublished content" banner. No visual or structural redesign.
4. `astro.config.mjs`: use the adapter that matches `deployment.adapter`. Never hardcode a host. Keep `output: "static"`; only the preview route is `prerender = false`.
5. Host headers: `/preview/*` with `Cache-Control: no-store` and `X-Robots-Tag: noindex`, in the format native to the declared host.
6. `sanity.config.ts`: `presentationTool` with `previewUrl.previewMode.enable = "/preview/enable"`.
7. `package.json`: add `preview:build` only for `mode: "build"`, and keep `SANITY_PREVIEW=1` out of the production build.

## Studio baseline

- The Studio must open on the current site copy, not an empty document.
- Build the baseline value from `src/static-data` in one module under `src/sanity/studio/**` and use it as the `siteContent` schema `initialValue`.
- Register a document action that re-applies the current copy ("Import current site copy") with a confirmation step, so editors can resync after the code copy changes.
- Use a singleton document: one `siteContent` document drives the preview.

## Constraints

- Never skip `/admin` because preview is `off`; `/admin` and preview are both mandatory whenever Sanity is enabled.
- Publishing in the Studio never updates the public site: the public copy comes from `src/static-data`, and images/alt come from the committed manifest, shipped with the build. Promote with the product CLI and build.
- Keep exactly one static `/admin` route: suppress the route injected by `@sanity/astro`.
- Never weaken public security headers or CSP. `X-Frame-Options: DENY` changes to `SAMEORIGIN` only when the Presentation iframe is enabled.
- Never set a cookie on a public route. Draft cookies stay scoped to the preview path.
- Never let preview mode reach the production build: refuse drafts when the target is `project.baseUrl`.
- Never add preview artifacts, adapters, dependencies or environment variables without `integrations.sanity`.
