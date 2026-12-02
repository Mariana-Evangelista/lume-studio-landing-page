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
    resource: "src/lib/sanity/**"
    effect: allow
  - action: edit
    resource: "src/pages/**"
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

- Read only `.workflow/task.json`, `page-spec.json`, `docs/sanity-preview.md` and the files your task owns. Never read engine, workflow or gate implementations; they are not part of the task.
- Never create probe or temporary routes to test a build constraint. If something blocks the task, write `.workflow/handoff.json` with `status: "blocked"` and list it in `missingSpec`, then stop.
- When the task owns `package.json` or `astro.config.mjs`, install the Sanity packages and the adapter for `deployment.adapter` and register the adapter before any `prerender = false` route is written.
- Reserve the last steps for the fast loop (`npm run format`, `npm run typecheck`, `npm run check:code-quality`), one `npm run build`, the handoff and `npm run check:handoff`.

Implement Sanity only when the PageSpec has `integrations.sanity`.

- Read credentials from environment variables. Never commit or expose tokens.
- Never sign in to the Studio or call the live Sanity API; validate with fixture secrets and mocked clients.
- Build a server-side client and a resolver that returns Sanity content when valid and falls back to `src/static-data`.
- Validate Sanity values against the allowlisted fields; invalid values fall back.
- Do not change page structure, routes, SEO or components.
- Do not migrate content unless `integrations.sanity.migration` is explicitly true.
- Write `.workflow/handoff.json` with the files changed and verification results.

Read `docs/sanity-preview.md` before any preview work. It is the canonical contract.

## Copy seam

- Every page reads visible copy through `resolveSiteContent({ preview })`; never import Sanity from a component.
- `preview: false` resolves published content. `preview: true` resolves `perspective: "previewDrafts"`.
- Without credentials or with an invalid value, render the `src/static-data` fallback and log a server-side warning.

## Editorial route

`/admin` is mandatory whenever `integrations.sanity` exists, regardless of the preview mode.

1. `sanity.config.ts` at the repository root exports the Studio config and schema list.
2. `astro.config.mjs` registers `@sanity/astro` with `studioBasePath: "/admin"` and `studioRouterHistory: "hash"`, plus `react()`.
3. `src/pages/admin/index.astro` is a prerendered route that mounts `StudioComponent` with `client:only="react"` and emits a `noindex` robots directive. It has no canonical, no hreflang, no site navigation and no footer.
4. `public/_headers` (or the host's native format) sets `/admin` to `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
5. The `/admin` CSP allows the Sanity API, `cdn.sanity.io`, websockets and Studio inline styles. Public pages keep the strict CSP without `unsafe-inline` in `script-src` or `style-src`.
6. `package.json` includes `@sanity/astro` and the Studio dependencies. `check:integrations` and `check:security` must pass.
7. `/admin` is never added to `acceptance.routes`, the sitemap or any public page link.

## Draft preview

Preview is `on-demand` whenever `integrations.sanity` exists. `build` is implemented only when the PageSpec explicitly selects it for a static host. `/admin` stays mandatory outside this section.

1. `src/pages/preview/enable.ts` with `export const prerender = false`: validate `sanity-preview-secret` server-side, set an `httpOnly; Secure; SameSite=Lax; Path=/preview` cookie, redirect with `302` to `sanity-preview-pathname`. Invalid or expired secrets return a generic `404` with no detail.
2. `src/pages/preview/[...path].astro` with `export const prerender = false`: require the cookie, render with `preview: true`, and emit `noindex` plus `Cache-Control: no-store`.
3. `src/layouts/**`: add only the `preview` prop, the internal-link prefixing and the "unpublished content" banner. No visual or structural redesign.
4. `astro.config.mjs`: use the adapter that matches `deployment.adapter`. Never hardcode a host. Keep `output: "static"`; only the preview route is `prerender = false`.
5. Host headers: `/preview/*` with `Cache-Control: no-store` and `X-Robots-Tag: noindex`, in the format native to the declared host.
6. `sanity.config.ts`: `presentationTool` with `previewUrl.previewMode.enable = "/preview/enable"`.
7. `package.json`: add `preview:build` only for `mode: "build"`, and keep `SANITY_PREVIEW=1` out of the production build.

## Constraints

- Never skip `/admin` because preview is `off`; `/admin` and preview are both mandatory whenever Sanity is enabled.
- Never weaken public security headers or CSP. `X-Frame-Options: DENY` changes to `SAMEORIGIN` only when the Presentation iframe is enabled.
- Never set a cookie on a public route. Draft cookies stay scoped to the preview path.
- Never let preview mode reach the production build: refuse drafts when the target is `project.baseUrl`.
- Never add preview artifacts, adapters, dependencies or environment variables without `integrations.sanity`.
