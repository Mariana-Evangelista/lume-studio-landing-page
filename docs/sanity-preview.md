# Sanity integration and draft preview

Sanity is an optional editorial layer. The recommended model is `publicContent: "code"`: visible copy lives in `src/static-data`, images and alt live in `src/assets/sanity/defaults` (seed) and `src/assets/sanity/overrides` (published) plus `src/images/sanity-manifest.json`, and the public build never calls Sanity. Only `/preview` reads Sanity in runtime. Both are enabled only by `integrations.sanity` in `page-spec.json`; a project without it carries no Sanity dependency, route, environment variable or preview artifact.

This document is the contract for the generated project and for the `sanity-integrator` agent. The README is the onboarding guide.

## What preview does

Preview lets an editor open the private Studio at `/admin`, edit copy, images and alt against the current site baseline, click **Preview**, and see the unpublished result rendered with the real components and CSS. Public pages stay prerendered, static and unchanged: the public build never calls Sanity.

Publishing in the Studio approves the document. In auto publish mode it triggers the relay, promotion, tests, build, bot commit and deploy; in manual mode the content is promoted into the code through a PR. Public pages stay static and never read Sanity. In development, the Studio action runs the same promotion and tests without commit or deploy:

```bash
npm run sanity:content:pull   # copy + media + alt
npm run sanity:content:check  # editorial drift check
```

That keeps the public site fast, fully static and immune to a Sanity outage.

## PageSpec contract

Enable the integration and choose a preview mode:

```json
{
  "integrations": {
    "sanity": {
      "projectId": "your-project-id",
      "dataset": "production",
      "apiVersion": "2026-01-01",
      "studioUrl": "https://your-project.sanity.studio",
      "publicContent": "code",
      "preview": {
        "mode": "on-demand",
        "route": "/preview"
      }
    }
  },
  "deployment": {
    "mode": "static",
    "adapter": "vercel"
  }
}
```

- `publicContent: "code"` is the recommended model: the public build reads `src/static-data` and committed media.
- `publicContent: "published"` remains supported by the engine for projects that deliberately read the published document at build time. It is not the default and it makes the build depend on Sanity.
- `preview.mode` accepts:
  - `on-demand`: default. Every host that can run a route. Requires `deployment.adapter` and its adapter package.
  - `build`: only when the host is static and cannot run a route. Requires `preview.origin`; no `deployment.adapter`.
- `off` is not valid when `integrations.sanity` is present: validation reports `sanity_preview_off`.
- The task plan installs the Sanity packages and the adapter package in a Sanity foundation task, and registers the adapter in `astro.config.mjs` before any `prerender = false` preview route is written.
- `preview.route` defaults to `/preview`. It must be an absolute path other than `/`. `preview.origin` is the separate origin that serves the preview build; it must differ from `project.baseUrl`.
- Public pages stay prerendered in every mode. Only the preview route sets `prerender = false`.

## Environment

| Variable                   | Purpose                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_SANITY_PROJECT_ID` | Project ID for the embedded Studio. Safe to expose; no secret.                                                  |
| `PUBLIC_SANITY_DATASET`    | Dataset for the embedded Studio. Safe to expose; must match the server dataset.                                 |
| `SANITY_PROJECT_ID`        | Server-side and tooling project ID; falls back to `integrations.sanity.projectId`.                              |
| `SANITY_DATASET`           | Server-side and tooling dataset; falls back to `integrations.sanity.datasets[environment]`.                     |
| `SANITY_API_VERSION`       | API version; defaults to `2026-01-01`.                                                                          |
| `SANITY_READ_TOKEN`        | Server-only read credential for the preview route and the promotion. Never expose it to the browser.            |
| `SANITY_WRITE_TOKEN`       | Tooling and editorial credential for seeding the Studio baseline. Never commit or bundle it.                    |
| `SANITY_PREVIEW_SECRET`    | Single-owner fallback only. Prefer the short-lived secret minted by the Studio. Never prefix it with `PUBLIC_`. |
| `SANITY_STUDIO_URL`        | Optional absolute Studio URL for a separately hosted Studio.                                                    |
| `SANITY_PREVIEW=1`         | Only for `preview:build`; never for the production build.                                                       |

Dataset precedence is `PUBLIC_SANITY_DATASET`, then `SANITY_DATASET`, then the PageSpec dataset for the current environment. Development and production never share a dataset.

`astro.config.mjs` loads `.env` with `process.loadEnvFile()` (Node 22) before registering `@sanity/astro`; do not add `dotenv` to the product. Server modules use one env loader that works in both `astro dev` and `astro build`.

`src/sanity/client.ts` is the only module that reads the read token. Components never query Sanity directly.

## Studio at /admin

- `/admin` is mandatory whenever `integrations.sanity` exists, regardless of the preview mode.
- It is a prerendered route that mounts the embedded Studio from `@sanity/astro` (hash history) with `studioBasePath: "/admin"` as a client-only React island.
- The project owns the route: `@sanity/astro` injects its own Studio route when `studioBasePath` is set, so the generated project suppresses that injection and keeps a single static `/admin` route.
- The Studio document starts from the current site copy: the schema defines an `initialValue` built from `src/static-data` and the media registry, the config uses a singleton document, and a document action re-applies the current copy to the published document and to the draft when one exists so drafts and published stay aligned; the seed deletes the section drafts so the baseline never leaves a stale draft.
- The Studio shows editable alt for every content image slot and validates the field. Every editable field validates inline like the alt field: required/min/max with explicit English messages for HTML, contact formats, amount and period formats, array counts and the pricing links/plans relationship; arrays use min/max equal to the baseline counts and media slots require their asset.
- It renders `<meta name="robots" content="noindex, nofollow">`, no canonical, no hreflang, no site layout and no analytics.
- The default editorial surface is the embedded Studio. `studioUrl` is only for a separately hosted deployment.
- `/admin` and `/preview` are excluded from `sitemap.xml` and are never linked from production pages.
- `/admin` sets `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
- `robots.txt` does not disallow them, so the `noindex` directive stays observable.
- The `/admin` CSP allows the Sanity API, `cdn.sanity.io`, websockets and Studio inline styles. Public pages keep the strict CSP without `unsafe-inline` in `script-src` or `style-src`.
- `/preview` may load `cdn.sanity.io` in `img-src` and `media-src` for drafts; public pages keep `img-src 'self' data:` and `media-src 'self'`.

## Draft preview flow

```text
Editor authenticated in /admin
  -> clicks Preview
  -> Studio mints a short-lived secret for that session
  -> /preview/enable?sanity-preview-secret=...&sanity-preview-pathname=...
       valid   -> httpOnly; Secure only on HTTPS; SameSite=Lax; Path=/preview -> 302 /preview<path>
       invalid -> generic 404
  -> /preview<path> renders the Studio perspective (drafts by default) with the same components and CSS
  -> Approve -> npm run sanity:content:pull -> PR -> build -> public site
```

The preview page mounts the visual editing overlay client-only and the preview client enables stega, so the Studio overlay connects and edits map back to fields. The overlay uses the `@sanity/astro` in-place refresh strategy: after an autosave it fetches the preview route again and morphs the new HTML into the live DOM, patching stega text directly from the document stream. The preview never reloads the page, so the scroll position, focus and mounted elements survive every edit. Because the morph syncs attributes from the server render, it strips `is-revealed` and `is-drifted` from existing targets; a preview-only observer restores those classes and reveals nodes inserted by the morph so no section goes invisible. Reload is only the failure fallback, and the public site never loads the overlay or the in-place runtime. Clean stega with `@vercel/stega` before measuring, comparing or splitting a string, then render the encoded suffix intact; `trim()` and `\s` splitting otherwise corrupt the payload and the overlay logs decode errors. Every editable non-text field must also render `data-sanity` from `createDataAttribute` so CTA destinations and images open the section document in Presentation. `astro.config.mjs` must also list `@sanity/visual-editing/react` and `react/compiler-runtime` in `vite.optimizeDeps.include`, otherwise Astro dev discovers them after hydration and loads a second React copy that fails with an invalid hook call. The preview resolver composes one `sectionContent` document per section instead of reading a single `siteContent` document.

The secret is consumed once and exchanged for a cookie. Internal navigation in preview never carries the secret in the URL. The preview page sets `Cache-Control: no-store, private` and `X-Robots-Tag: noindex`, shows an unpublished-content banner and prefixes internal links so navigation stays under `/preview`.

The preview follows the Presentation perspective. `onPerspectiveChange` persists `drafts` or `published` in a preview-scoped cookie, and the route, the resolver and the media endpoint read that cookie. Drafts renders the unpublished edits, while published renders the last published documents, so switching the Studio perspective reloads the preview once and never shows draft content under published. Content Releases and scheduling are off by default through `integrations.sanity.releases: false`, so Presentation only offers the drafts and published perspectives.

Internal anchor links in the preview never reload the page: a preview-only history adapter publishes pathname and search to Presentation without the hash, and a preview-only click handler scrolls hash links without changing the URL. Image overrides update live: `SiteImage` marks preview images with `data-preview-media-slot`, preview media URLs carry the asset ref and the section revision, the preview media endpoint serves the document ref while honoring the requested ref when the client revision matches, and a preview-only `usePresentationQuery` component updates `src` and `alt` as drafts change, so a saved or discarded draft re-fetches the image. A preview-only draft watch polls the section draft ids and reloads when a draft disappears, so discarding or publishing a draft reverts the preview even when Presentation drops the refresh. In the published perspective the preview reloads once when a section revision changes, so a publish updates text and images automatically. The live query is an alpha API; the in-place morph remains the fallback after autosave.

## Copy, media and alt seams

Public pages read visible copy directly from `src/static-data`; they never import `src/sanity` and never fetch Sanity during the build. Managed images and alt come from the committed manifest.

The preview route reads drafts or the published perspective through preview-only resolvers:

```ts
const siteContent = await resolvePreviewSiteContent();
const media = await resolvePreviewMedia();
```

- `src/static-data` is the only copy source for public pages and ships with the build.
- `src/assets/sanity/defaults` and `src/assets/sanity/overrides` plus `src/images/sanity-manifest.json` are the only media sources for public pages.
- `resolvePreviewSiteContent()` uses the perspective stored in the preview-scoped cookie (drafts by default, published when the Studio selects it) and is only reachable from the preview route.
- `resolvePreviewMedia()` returns draft image URLs and alt, validates them against the same limits and falls back to the baseline.
- The resolver validates every Sanity value against `SANITY_ALLOWLIST` and keeps the static value when a field is missing, empty or invalid.
- A failed preview request logs a server-side warning and falls back to static copy. A missing document outside preview stays silent, because the static fallback is the expected state.
- Components receive copy, media and alt through typed props and never import Sanity.

## Promotion

| Command                        | Behavior                                                                  |
| ------------------------------ | ------------------------------------------------------------------------- |
| `npm run sanity:copy:pull`     | Promote the approved copy into `src/static-data/site-content.ts`.         |
| `npm run sanity:media`         | Promote images, alt and enabled video into `src/assets/sanity/overrides`. |
| `npm run sanity:content:pull`  | Run copy and media in one two-phase transaction with rollback.            |
| `npm run sanity:copy:check`    | Compare the published copy with the code and report drift.                |
| `npm run sanity:media:check`   | Offline manifest/file/alt check; safe for CI.                             |
| `npm run sanity:content:check` | Copy drift plus the offline media check.                                  |

- `sanity:copy:pull` preserves `meta`, `notFound`, hrefs, SEO and any field Sanity does not own.
- The promotion never reads `prototype/`, `page-spec.json` or `scripts/`; those paths do not exist after the eject.
- The promotion never runs in `prebuild`, `predev`, `build` or deploy.
- `sanity:content:pull` prepares both sides before writing and restores the previous files if the commit fails.
- An image replacement requires a new alt; an alt-only change updates the manifest without downloading the image again.
- Old managed images are deleted because the managed folder is replaced as a whole.

## Publish automation

`integrations.sanity.publish` selects the editorial deploy mode:

- `manual`: promotion and commit happen in a content PR; the deploy workflow runs on manual dispatch and runs `sanity:media:check`, without a relay or bot.
- `auto`: a Sanity publish triggers the webhook, relay, promotion, tests, one build, preview smoke, bot commit and `vercel promote`; no PR is required. Failures are written to `deploymentStatus` and shown in the Studio.

`publish.dev.mode: "test"` runs the same promotion and tests in development without commit or deploy. `DEPLOY_ENABLED=false` blocks production deploy until enabled; the deploy workflow never runs on push, and a publish received while the switch is off writes `deploymentStatus: disabled`.

Development envs live in `.env`; deploy envs and secrets are added later in GitHub Actions and Vercel. The workflow never reads `.env`.

Multi-page is optional: the document uses `pages` with one `index` for a landing and one entry per PageSpec page when `content.pages` exists. All repository artifacts are in English.

## Invariants

1. `astro.config.mjs` keeps `output: "static"`. There is no project-wide SSR.
2. `integrations.sanity` is the only trigger. Without it: no `@sanity/client`, no `src/sanity`, no Sanity config or environment variable, no preview or admin route, no adapter.
3. With `integrations.sanity`, `/admin` is required and preview is `on-demand`; only `build` is a host-driven exception.
4. The public build never calls Sanity and needs no read token. `src/static-data` and the committed media are the only public sources.
5. Exactly one static `/admin` route exists: the project owns it and suppresses the route injected by `@sanity/astro`.
6. Publishing in auto mode triggers the automated pipeline; manual mode promotes through a PR and a build. The public site only changes after a successful build/deploy.
7. Public headers stay intact: `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options: DENY`. Only the Presentation iframe changes `DENY` to `SAMEORIGIN` or `frame-ancestors 'self'`.
8. Public HTML, canonical, hreflang, `sitemap.xml`, `robots.txt` and client JavaScript stay identical to a build without preview.
9. Defaults preserve current behavior: `deployment.mode` is `"static"` and `preview.mode` is `"on-demand"` whenever Sanity is enabled.
10. Preview access is authenticated and temporary. The Studio mints a `sanity.previewUrlSecret`; the enable route validates it with `validatePreviewUrl` and the read client. `SANITY_PREVIEW_SECRET` is a single-owner fallback used only to sign the session, and the cookie sets `Secure` only on HTTPS.
11. `/preview` and `/admin` are private: `noindex`, `X-Robots-Tag: noindex`, `Cache-Control: no-store, private`, no analytics and no third-party scripts.
12. The deployment host comes from `deployment.adapter`. No host, adapter or platform API is hardcoded in product code.
13. No preview artifacts exist without `integrations.sanity`.
14. Managed media is committed, pruned and checked offline; the public build downloads nothing.
15. The copy, media and alt promotions are product code under `src/sanity/cli` and survive `engine:eject`.

## Static-only preview

When the host cannot run a route, use build mode:

```json
{
  "integrations": {
    "sanity": {
      "projectId": "your-project-id",
      "dataset": "production",
      "preview": {
        "mode": "build",
        "route": "/preview",
        "origin": "https://preview.example.com"
      }
    }
  },
  "deployment": {
    "mode": "static"
  }
}
```

The generated project adds a `preview:build` script that sets `SANITY_PREVIEW=1`. Deploy that output only to `preview.origin`; never set `SANITY_PREVIEW=1` in the production build.

## Validation

Run:

```bash
npm run check:integrations
npm run check:security
npm run check:media
npm run sanity:media:check
npm run build
npm run test:e2e
```

`check:integrations` reports, among others:

| Code                                                | Cause                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| `preview_unexpected`, `admin_unexpected`            | Preview or admin artifacts exist without `integrations.sanity`.             |
| `sanity_preview_off`                                | Sanity is enabled but `preview.mode` is `off`.                              |
| `preview_adapter_missing`                           | `on-demand` is enabled without `deployment.adapter`.                        |
| `preview_adapter_package_missing`                   | The adapter package for `deployment.adapter` is absent from `package.json`. |
| `preview_build_with_adapter`                        | `build` mode declares `deployment.adapter`.                                 |
| `preview_origin_missing`                            | `build` mode has no `preview.origin`.                                       |
| `preview_route_prerendered`                         | The preview route is listed in `deployment.prerender`.                      |
| `preview_route_missing`, `preview_route_indexable`  | The preview route is absent or lacks `noindex`.                             |
| `admin_route_missing`                               | Sanity is enabled but `/admin` is missing.                                  |
| `admin_studio_missing`                              | `/admin` exists but does not mount the embedded Studio.                     |
| `sanity_config_missing`                             | The root `sanity.config.*` file is missing.                                 |
| `sanity_studio_package_missing`                     | The Studio is embedded without `@sanity/astro`.                             |
| `admin_headers_missing`                             | `/admin` lacks `no-store` or `X-Robots-Tag: noindex`.                       |
| `admin_in_sitemap`, `admin_linked_from_public_page` | `/admin` leaks into the sitemap or a public link.                           |
| `admin_route_indexable`                             | `/admin` lacks `noindex`.                                                   |
| `preview_secret_public_prefix`                      | A preview secret is exposed with a `PUBLIC_` prefix.                        |

`check:security` also fails when a built `/preview` or `/admin` page lacks a `noindex` robots directive.

`astro preview` cannot serve on-demand routes with the Vercel adapter, so `/preview` is validated by module tests and on the deployed preview, not by the local e2e suite.

## After eject

The workflow is removed; the Sanity integration is not. The product keeps:

- `src/sanity/**`, including `src/sanity/cli/**`;
- `src/images/registry.ts` and `src/images/sanity-manifest.json`;
- `src/assets/sanity/defaults/**` and `src/assets/sanity/overrides/**`;
- `docs/sanity-preview.md` and `docs/sanity-media.md`;
- `sanity.config.*`, `sanity.cli.*` and the product scripts.

`npm run sanity:content:pull` is the only way to promote approved content after the handoff. The public build stays static and offline.

## Troubleshooting

| Symptom                           | Check                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/preview` returns `404`          | The secret expired or was already consumed; reopen **Preview** from `/admin`.                                      |
| Preview shows published copy      | The preview cookie is missing, or the resolver fell back to static data. Check the server log.                     |
| Studio panel is blank             | The iframe is blocked by CSP or `X-Frame-Options`; Presentation requires `SAMEORIGIN` or `frame-ancestors 'self'`. |
| `preview_adapter_missing`         | Set `deployment.adapter` and install its adapter package, or switch to `build` mode.                               |
| `preview_build_with_adapter`      | Remove `deployment.adapter` for `build` mode.                                                                      |
| Public page sets a preview cookie | The cookie path is wrong; it must be scoped to `/preview`.                                                         |
| `preview_unexpected`              | Remove preview/admin artifacts, or declare `integrations.sanity`.                                                  |
| Managed image is missing          | Run `npm run sanity:media:check`; the manifest references a file that is not committed.                            |
| New image has the old alt         | Review the alt in the Studio; the promotion rejects an unchanged alt after an asset change.                        |

## Limits

- Preview is editorial only. It does not migrate content, change layout or affect public SEO.
- Cold starts on the preview host are accepted.
- A single-owner deployment may use `SANITY_PREVIEW_SECRET`; multi-editor projects should use the Studio-minted secret.
- Shared caches must honor `Cache-Control: no-store, private` on `/preview` and `/admin`.
- Eject removes the workflow, not the generated Sanity integration. Keep the integration only when the site uses it.
