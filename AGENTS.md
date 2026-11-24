# Landing Page Engine Rules

## Output format

- When asked for JSON, return ONLY valid JSON. No prose, no markdown fences.

- When a JSON schema or example is provided, follow it exactly.

- Do NOT invent new shapes (e.g. DOM trees with "type" / "children").
Use only the fields specified in the schema/example.

## Code style

- Use Astro (.astro) for static content; React (.tsx) only for interactive islands.

- Use Tailwind classes only. Never `<style>` tags or `style=""` attributes.

- Styling priority:
    1. Canonical Tailwind utilities and theme tokens (`@theme`).
    1. Relative units (`rem`, `em`, `%`, `vw`, `vh`, `clamp`) when no canonical utility/token exists.
    1. `px` only when technically necessary, with justification in the task/PR. Never introduce ad-hoc pixel scales.

- Do not use arbitrary values when a canonical Tailwind utility or token already exists.

- Use `react-icons` for all interface icons.

- Prefer composition and extraction over duplicated markup or logic.

## Clean code

- One responsibility per module or component. Components render; copy modules resolve the PageSpec; site/SEO config lives in `src/config`; locale routing lives in `src/i18n`; types live in `src/types`.

- Separate rendering, copy/i18n, routing, SEO, assets, and tests. Do not mix layout markup with SEO metadata or copy lookup.

- Shared UI belongs in `src/components/ui`; shared social behavior in `src/components/social`; section-specific helpers and sub-components stay inside the section folder.

- Keep files focused and readable. Prefer early returns, explicit names, and small helpers over deep nesting.

- No dead code, unused exports, commented-out code, or duplicated markup.

- Comments explain why, not what. Prefer self-explanatory names.

- Use explicit types at boundaries; avoid `any` when a precise type exists.

- Tests use shared helpers and derive expected copy from `page-spec.json`.

## Copy and i18n

- `page-spec.json` is the canonical source for page structure, default visible copy, SEO metadata, assets, routes, and 404 content. When `integrations.sanity` is present, Sanity may override only the visible text fields and supporting-image slots explicitly allowlisted by the PageSpec. Never hardcode, duplicate, or re-type user-facing strings in components, layouts, section modules, or tests.

- Section copy modules live in `src/i18n/sections/<section>.ts` and resolve typed content through the shared `copyFromSpec` layer in `src/i18n/page-spec.ts`. With Sanity enabled, a server-side resolver validates and overlays allowlisted Sanity values on PageSpec defaults before section modules expose content to components. Missing or invalid Sanity values fall back to PageSpec defaults. Components must never query Sanity directly.

- Keep shared i18n infrastructure at the root of `src/i18n/` (`index.ts`, `locale.ts`, `routing.ts`, `preference.ts`, `localized.ts`, `page-spec.ts`). Do not create per-locale files (`en.ts`, `pt.ts`) or a parallel copy registry.

- Locales are URL-based, for example: `/` is English and `/pt-br/` is Portuguese. Based on users's explicit preference.

- The server resolves the request locale before rendering (cookie > `Accept-Language` > default). The cookie only stores the user's explicit preference.

- Do not reintroduce client-side copy swapping or duplicate both languages in the DOM.

- Tests in `tests/project/` derive expected copy from `tests/utils/copy.ts` or `page-spec.json`, never from literal strings.

- If a needed string or editable field is missing from the PageSpec, report it instead of inventing copy or schema fields. Changing default copy, structure, field allowlists, routes, or SEO is a `page-spec.json`-only edit. Authorized published text/image overrides belong in Sanity only when the integration is present and only for fields explicitly allowlisted by the PageSpec.

## Multi-page and integrations

- Landing pages use `content.sections`. Institutional sites set `project.siteType` to `"institutional"` and define `content.pages`.

- Each page has a unique `id`, a `path`, a `name`, its own `sections`, and optional page-level `seo`. Every page path must appear in `acceptance.routes`, and the set must include a page with path `/`.

- Multi-page tasks are tagged `[page:<pageId>] [section:<sectionId>]`. Page-scoped components and copy modules live under the page id (for example `src/components/about/hero/` and `src/i18n/sections/about/hero.ts`).

- Sanity is opt-in: integration is allowed only when `integrations.sanity` is present in the PageSpec. Without it, do not add Sanity dependencies, imports, environment variables, schemas, or queries. When enabled, Sanity is an override layer for allowlisted copy and supporting images only; it must not control page structure, routes, SEO, layout, links, or technical settings.

- With Sanity enabled, add `@sanity/client` to `libraries.allowed`, install it in the worktree, and fetch content server-side through a shared resolver. Validate Sanity responses against the PageSpec allowlist and fall back to PageSpec defaults for missing or invalid values. Read credentials from environment variables only. Never commit tokens, expose them to the client, or query Sanity directly from components.

- Sections without `boundingBox` are skipped by the visual gate. The behavior gate runs the e2e suite so every route can be covered.

- Every path listed in `acceptance.routes` must have a Playwright e2e test; institutional sites cannot rely on the home route only.

## Task planning

- Group tasks by vertical slice (hero, social proof, FAQ, form), not by layer.

- Each task must be small enough to produce one reviewable PR.

- Plan production work explicitly when the PageSpec requires it: locale routes, canonical/hreflang, Open Graph, JSON-LD, sitemap/robots, 404, manifest/icons, security headers, and cache.

- Tests must never change the UI to satisfy an assertion. Fix the test or the implementation instead.

## Production requirements

### SEO

- `title`, `description`, `canonical`, and `robots` come from the PageSpec.

- Emit reciprocal `hreflang` alternates on every indexable locale route.

- Open Graph and Twitter cards use an absolute 1200x630 image (`/og.png`) and `summary_large_image`.

- Publish structured data: `Person`, `WebSite`, and `ProfilePage`, derived from the PageSpec.

- `/sitemap.xml` includes every indexable locale URL with `xhtml:link` alternates.

- `/robots.txt` allows crawling and points to the absolute sitemap URL.

- The 404 page is localized, uses `noindex,follow`, and emits no canonical or hreflang.

### Assets

- Keep `favicon.ico`, `favicon.svg` (copy of the logo), `apple-touch-icon.png` (180x180), `icon-192.png`, `icon-512.png`, `site.webmanifest`, and `og.png` (1200x630).

- Regenerate icons with `npm run generate:icons` and the Open Graph image with `npm run generate:og` when branding changes.

- `/site.webmanifest` is prerendered and reads its metadata from the PageSpec.

### Security and caching

- Preserve `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `X-Frame-Options`.

- CSP is generated by Astro `security.csp` with hashes for inline scripts/styles. Never add `'unsafe-inline'` to `script-src`.

- Cache policy: HTML `no-cache`; hashed assets `public, max-age=31536000, immutable`; fonts `public, max-age=604800`.

- Do not weaken CSP or security headers to make a test or a third-party script work.

### Deployment

- DNS, host, HTTPS, and the `www` redirect are manual and happen after the projects/CTA work.

- When deploying to a static host, move the locale redirect and security headers from middleware to the host configuration.

- Keep `page-spec.json` (`project.baseUrl`, `seo.canonical`, `seo.ogImage`, `notFound`) as the deployment source of truth.

### Production gates

- `npm run lint`

- `npm run typecheck`

- `npm run build`

- `npm run test:unit`

- `npm run test:integration`

- `npm run test:e2e` (includes `@visual`)

- `npm run check:imports`

## Test reliability

- Use the shared `gotoPage` helper (`tests/utils/navigation.ts`) for navigation. It waits for `domcontentloaded` and applies a bounded font wait.

- Use `waitForFonts` or `waitForVisualStability` when typography or screenshots depend on fonts.

- Do not change the UI to make a test pass. Fix the test or the implementation instead.

- Update visual baselines only when the UI change is intentional and reviewed.

## Visual regression

- Every new section must ship a Playwright visual snapshot in `tests/project/visual/<section>.spec.ts`, tagged `@visual`, covering desktop, tablet, and mobile.

- The snapshot is part of the section's acceptance criteria; update the committed images when the section UI changes.

- Capture against the production preview, never the Astro dev server.

- Use the shared `gotoPage` helper for navigation and `waitForVisualStability` before screenshots.

- Never change the UI to make a snapshot or an assertion pass. Update the baseline only when the UI change is intentional.

## CRITICAL: Load `mastra` skill first

Load the `mastra` skill BEFORE any Mastra work. Never rely on cached knowledge — APIs change between versions.

## Rules

- Register all agents, tools, workflows, and scorers in `src/mastra/index.ts`

- Use the `dev` and `build` scripts from `package.json` instead of running `mastra dev` / `mastra build` directly

- Agent behavior lives in `.opencode/agents` and `.opencode/skills`; keep workflow prompts short and step-local instead of maintaining a second rules module.

## Resources

- [Mastra Documentation](https://mastra.ai/llms.txt)

- [Skills Discovery](https://mastra.ai/.well-known/skills/index.json)
