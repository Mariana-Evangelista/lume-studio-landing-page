# Sanity integration and draft preview

Sanity is an optional, server-side overlay for allowlisted copy and supporting images. Draft preview is `on-demand` whenever the integration is enabled. Both are enabled only by `integrations.sanity` in `page-spec.json`; a project without it carries no Sanity dependency, route, environment variable or preview artifact.

This document is the contract for the generated project and for the `sanity-integrator` agent. The README is the onboarding guide.

## What preview does

Preview lets an editor open the private Studio at `/admin`, click **Preview**, and see unpublished copy rendered with the real components and CSS. Public pages stay prerendered and unchanged. Preview never changes structure, routes, SEO, layout or links.

Out of scope: content migration, layout changes and public SEO changes.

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

`preview.mode` accepts:

| Mode        | Use it when                                          | Requirements                                  |
| ----------- | ---------------------------------------------------- | --------------------------------------------- |
| `on-demand` | Default. Every host that can run a route.            | `deployment.adapter` and its adapter package. |
| `build`     | Only when the host is static and cannot run a route. | `preview.origin`; no `deployment.adapter`.    |

`off` is not valid when `integrations.sanity` is present: validation reports `sanity_preview_off`. The enum keeps `off` only to read legacy specs, which are lifted to `on-demand` by the PageSpec generator.

The task plan installs the Sanity packages and the adapter package for `deployment.adapter` in a Sanity foundation task, and registers the adapter in `astro.config.mjs` before any `prerender = false` preview route is written. Preview and Studio tasks depend on that foundation task.

`preview.route` defaults to `/preview`. It must be an absolute path other than `/`. `preview.origin` is the separate origin that serves the preview build; it must differ from `project.baseUrl`.

Public pages stay prerendered in every mode. Only the preview route sets `prerender = false`.

## Environment

| Variable                | Purpose                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `SANITY_PROJECT_ID`     | Server-side project ID; falls back to `integrations.sanity.projectId`.                                          |
| `SANITY_DATASET`        | Server-side dataset; falls back to `integrations.sanity.dataset`.                                               |
| `SANITY_API_VERSION`    | API version; defaults to `2026-01-01`.                                                                          |
| `SANITY_READ_TOKEN`     | Server-only read credential. Never expose it to the browser.                                                    |
| `SANITY_WRITE_TOKEN`    | Tooling and editorial credential. Never commit or bundle it.                                                    |
| `SANITY_PREVIEW_SECRET` | Single-owner fallback only. Prefer the short-lived secret minted by the Studio. Never prefix it with `PUBLIC_`. |
| `SANITY_STUDIO_URL`     | Optional absolute Studio URL for a separately hosted Studio.                                                    |
| `SANITY_PREVIEW=1`      | Only for `preview:build`; never for the production build.                                                       |

`src/sanity/client.ts` is the only module that reads the read token. Components never query Sanity directly.

## Studio at /admin

- `/admin` is mandatory whenever `integrations.sanity` exists, regardless of the preview mode.
- It is a prerendered route that mounts the embedded Studio from `@sanity/astro` (hash history) with `studioBasePath: "/admin"` as a client-only React island.
- It renders `<meta name="robots" content="noindex, nofollow">`, no canonical, no hreflang, no site layout and no analytics.
- The default editorial surface is the embedded Studio. `studioUrl` is only for a separately hosted deployment.
- `/admin` and `/preview` are excluded from `sitemap.xml` and are never linked from production pages.
- `/admin` sets `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
- `robots.txt` does not disallow them, so the `noindex` directive stays observable.
- The `/admin` CSP allows the Sanity API, `cdn.sanity.io`, websockets and Studio inline styles. Public pages keep the strict CSP without `unsafe-inline` in `script-src` or `style-src`.

## Draft preview flow

```text
Editor authenticated in /admin
  -> clicks Preview
  -> Studio mints a short-lived secret for that session
  -> /preview/enable?sanity-preview-secret=...&sanity-preview-pathname=...
       valid   -> httpOnly; Secure; SameSite=Lax; Path=/preview -> 302 /preview<path>
       invalid -> generic 404
  -> /preview<path> renders drafts with the same components and CSS
  -> Approve -> Publish -> production build -> public site
```

The secret is consumed once and exchanged for a cookie. Internal navigation in preview never carries the secret in the URL. The preview page sets `Cache-Control: no-store, private` and `X-Robots-Tag: noindex`, shows an unpublished-content banner and prefixes internal links so navigation stays under `/preview`.

## Copy seam

Pages read visible copy through one resolver:

```ts
const siteContent = await resolveSiteContent({ preview: false });
```

- `preview: false` resolves published content.
- `preview: true` uses the `previewDrafts` perspective.
- `src/static-data` remains the fallback and the only copy source when Sanity is absent or a value is invalid.
- The resolver validates every Sanity value against `SANITY_ALLOWLIST` and keeps the static value when a field is missing, empty or invalid.
- A failed request or a missing document logs a server-side warning and falls back to static copy. It never blocks the page.

## Invariants

1. `astro.config.mjs` keeps `output: "static"`. There is no project-wide SSR.
2. `integrations.sanity` is the only trigger. Without it: no `@sanity/client`, no `src/sanity`, no Sanity config or environment variable, no preview or admin route, no adapter.
3. With `integrations.sanity`, `/admin` is required and preview is `on-demand`; only `build` is a host-driven exception.
4. Public headers stay intact: `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options: DENY`. Only the Presentation iframe changes `DENY` to `SAMEORIGIN` or `frame-ancestors 'self'`.
5. Public HTML, canonical, hreflang, `sitemap.xml`, `robots.txt` and client JavaScript stay identical to a build without preview.
6. Defaults preserve current behavior: `deployment.mode` is `"static"` and `preview.mode` is `"on-demand"` whenever Sanity is enabled.
7. Preview access is authenticated and temporary. The Studio mints the secret; the server validates it with the read token. `SANITY_PREVIEW_SECRET` is a single-owner fallback only.
8. `/preview` and `/admin` are private: `noindex`, `X-Robots-Tag: noindex`, `Cache-Control: no-store, private`, no analytics and no third-party scripts.
9. The deployment host comes from `deployment.adapter`. No host, adapter or platform API is hardcoded in product code.
10. No preview artifacts exist without `integrations.sanity`.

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

## Limits

- Preview is editorial only. It does not migrate content, change layout or affect public SEO.
- Cold starts on the preview host are accepted.
- A single-owner deployment may use `SANITY_PREVIEW_SECRET`; multi-editor projects should use the Studio-minted secret.
- Shared caches must honor `Cache-Control: no-store, private` on `/preview` and `/admin`.
- Eject removes the workflow, not the generated Sanity integration. Keep the integration only when the site uses it.
