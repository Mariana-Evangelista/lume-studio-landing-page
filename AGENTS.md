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
  1. Canonical Tailwind utilities and theme tokens (`@theme`) in `src/styles/global.css`.
  1. Relative units (`rem`, `em`, `%`, `vw`, `vh`, `clamp`) when no canonical utility/token exists.

- Never use `px` in layout, spacing, typography or radius. Never use arbitrary Tailwind values that contain `px`.

- Do not use arbitrary values when a canonical Tailwind utility or token already exists.

- Canonical replacements: `w-[32rem]` → `w-lg`, `max-w-[32rem]` → `max-w-lg`, `min-w-[24rem]` → `min-w-sm`, `p-[2rem]` → `p-8`, `m-[0.5rem]` → `m-2`, `gap-[0.75rem]` → `gap-3`, `text-[0.875rem]` → `text-sm`, `rounded-[0.5rem]` → `rounded-lg`. Variants and negatives keep their prefix: `md:w-[36rem]` → `md:w-xl`, `-mt-[2rem]` → `-mt-8`.

- Run `npm run check:code-quality` for canonical suggestions. `npm run suggest:tailwind -- "w-[32rem] md:p-[2rem]"` resolves one-off class strings. Custom `@theme` tokens take priority over the default Tailwind scales.

- Run `npm run format` after large edits and `npm run format:check` before handoff. Prettier formats code and sorts Tailwind classes; it does not replace type, code-quality or test gates.

- `src/styles/global.css` is the only product CSS file. Do not add another `.css` file under `src`.

- Use `react-icons` for all interface icons.

- Prefer composition and extraction over duplicated markup or logic.

## Clean code

- One responsibility per module or component. Components render; copy modules resolve the PageSpec; site/SEO config lives in `src/config`; locale routing lives in `src/i18n`; types live in `src/types`.

- Separate rendering, copy/i18n, routing, SEO, assets, and tests. Do not mix layout markup with SEO metadata or copy lookup.

- Landing sections live in `src/components/sections/<section>/`: keep only `index.astro` at the section root, put rendered subcomponents in `components/`, and put behavior, copy and helper modules in `scripts/`. Do not place other `.astro` files or TypeScript modules at the section root.

- Reusable UI primitives belong in `src/components/ui` and must be reused with variants instead of duplicated markup. `CtaLink` is the canonical link CTA: choose `solid`, `outline` or `text`, with `tone`, `size` and `fullWidth` variants as needed.

- Section media belongs in `src/assets/<section>/`; media shared by more than one section belongs in `src/assets/shared/`. Never keep images, video or fonts under `src/components`.

- Section-specific helpers and subcomponents stay inside the section folder (`scripts/` and `components/`); cross-page behavior goes in `src/scripts`. Do not create `*-styles.ts` modules: keep Tailwind classes in the component or tokens in `src/styles/global.css`.

- Keep files focused and readable. Prefer early returns, explicit names, and small helpers over deep nesting.

- Structure by responsibility, not line count. There is no line-count quota: avoid one-function files and modules that mix unrelated state, helpers or behavior. Split when a module has a second reason to change, real reuse or distinct state; keep private helpers with their owner.

- Split behavior scripts by functionality and load each script only where it is needed. Section behavior lives in the section's `scripts/`; `src/scripts` is only for cross-page behavior.

- No dead code, unused exports, commented-out code, or duplicated markup.

- Generated outputs `src/styles/global.css`, `src/config/site.ts`, `src/static-data/pages.ts` and `public/fonts/**` are read-only for agents; write them only through the sanctioned materializers (`npm run page-spec:generate` for remote font download, `npm run content:materialize` for local font installation). Prototype fonts are copied there and `@font-face` rules are generated from `designReference.fonts`.

- Product code has no comments in `src/components`, `src/layouts`, `src/pages`, `src/scripts`, `src/static-data`, `src/config`, `src/i18n`, `src/styles`, `tests/project`, or `tests/utils`. Use self-explanatory English names instead.

- Identifiers, variables and functions are English and semantic.

- Use explicit types at boundaries; avoid `any` when a precise type exists.

- Tests use shared helpers and derive expected copy from `src/static-data` or fixtures, never literal strings.

## Copy and i18n

- `page-spec.json` v2 is orchestration only: project, design reference, page/section identity, behaviors, project rules, libraries, integrations, SEO, routes, and 404. Visible copy lives in `prototype/copy.json` and is materialized into `src/static-data`; never hardcode, duplicate, or re-type user-facing strings in components, layouts, or tests.

- The builder may read `prototype/**` as read-only evidence and may use its HTML, CSS and JavaScript as a starting reference for structure, spacing, grid, responsive behavior and assets. The delivered code must still be rewritten as Astro, Tailwind and TypeScript with product components; never import or serve prototype CSS/JS at runtime, copy visible text outside `src/static-data`, or reference `/prototype/...` in product code.

- Single-locale copy lives in `src/static-data/site-content.ts`; multi-locale copy lives in `src/static-data/<locale>/site-content.ts`. Do not create `src/i18n/sections` or a `copyFromSpec` runtime layer. With Sanity enabled, a server-side resolver validates allowlisted Sanity values and falls back to the static-data copy. Components must never query Sanity directly.

- Multi-locale routing lives in `src/i18n/{routing,locale,content}.ts`; single-locale projects have no `src/i18n`. Do not create `page-spec.ts`, per-locale copy modules, or a parallel copy registry; copy lives in `src/static-data`.

- Single-locale projects have no `src/i18n`, no locale-prefixed routes, and no hreflang.

- Multi-locale projects use Astro native i18n for routing only: the default locale is unprefixed and others use `/pt-br/...`. Copy stays in `src/static-data/<locale>/site-content.ts`. Never duplicate both languages in the DOM or swap copy on the client.

- Tests in `tests/project/` derive expected copy from `src/static-data` or test fixtures, never from literal strings or `page-spec.json`.

- If a required copy key or field is missing, report it instead of inventing copy. Copy changes belong in `prototype/copy.json` and `src/static-data`; structure, routes, and SEO changes belong in `page-spec.json`. Sanity overrides only allowlisted fields when `integrations.sanity` is present.

- `check:code-quality` excludes `src/static-data/site-content.ts` and `src/static-data/<locale>/site-content.ts` from copy-text rules (`px`, English identifiers, comment markers inside copy strings). Real code in `src/static-data/types.ts`, `pages.ts` and other product modules is still scanned.

## Multi-page and integrations

- Landing pages use `content.sections`. Institutional sites set `project.siteType` to `"institutional"` and define `content.pages`.

- Each page has a unique `id`, a `path`, a `name`, its own `sections`, and optional page-level `seo`. Every page path must appear in `acceptance.routes`, and the set must include a page with path `/`.

- Multi-page tasks are tagged `[page:<pageId>] [section:<sectionId>]`. Page-scoped components live under the page id (for example `src/components/about/hero/`). Copy keys are resolved from `src/static-data` and may be nested by page and section.

- Sanity is opt-in: integration is allowed only when `integrations.sanity` is present in the PageSpec. Without it, do not add Sanity dependencies, imports, environment variables, schemas, or queries. When enabled, Sanity is an override layer for allowlisted copy and supporting images only; it must not control page structure, routes, SEO, layout, links, or technical settings.

- With Sanity enabled, add `@sanity/client` to `libraries.allowed`, install it in the worktree, and fetch content server-side through a shared resolver. Validate Sanity responses against the PageSpec allowlist and fall back to PageSpec defaults for missing or invalid values. Read credentials from environment variables only. Never commit tokens, expose them to the client, or query Sanity directly from components.

- Draft preview follows `docs/sanity-preview.md`. It is on-demand only: every public page stays prerendered, `output` stays `"static"`, and only the preview route sets `prerender = false`. The deployment host comes from `deployment.adapter`; never hardcode a host, adapter or platform API. `preview.mode` defaults to `"off"`. `/preview` and `/admin` render `noindex` and are never linked from production pages or listed in the sitemap. Pages read copy only through `resolveSiteContent({ preview })`. The Studio mints a short-lived secret, the enable route exchanges it for a cookie scoped to the preview path, and `SANITY_PREVIEW_SECRET` is a single-owner fallback only. Never add preview artifacts without `integrations.sanity`.

- Sections without `boundingBox` are skipped by the visual gate. The behavior gate runs the e2e suite so every route can be covered.

- Every path listed in `acceptance.routes` must have a Playwright e2e test; institutional sites cannot rely on the home route only.

## Task planning

- Group tasks by vertical slice (hero, social proof, FAQ, form), not by layer.

- Each task must be small enough to produce one reviewable PR.

- Plan production work explicitly when the PageSpec requires it: locale routes, canonical/hreflang, Open Graph, JSON-LD, sitemap/robots, 404, manifest/icons, security headers, and cache.

- `astro-builder` implements UI, SEO assets/404 and e2e/visual test code. `architecture-reviewer`, `seo-auditor`, `qa-reviewer` and `cro-auditor` are read-only auditors that write only `.workflow/*-report.json`. Auditor tasks are `reportOnly`: they complete without a PR, and their reports are preserved under `data/artifacts/<runId>/.workflow`.

- After `e2e-and-gates`, the plan runs a bounded `architecture-refactor` task and then an independent `architecture-audit`, before SEO, QA and CRO. The refactor may only address reuse, section boundaries, asset placement and dead code; it must not change copy, routes, SEO, interactions or visual baselines. The audit reports `error` findings that block the workflow before any PR is created. After the audits, one `remediation` builder task consumes the reports, fixes non-blocking findings such as warnings, reruns the gates, and completes without a PR when nothing needs fixing.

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

- Keep `favicon.ico`, `favicon.svg`, `apple-touch-icon.png` (180x180), `icon-192.png`, `icon-512.png`, `site.webmanifest`, and `og.png` (1200x630).

- `favicon.ico`, `favicon.svg` and `og.png` are provided manually and are never generated. Regenerate only the composed icons with `npm run generate:icons`; `npm run check:brand-assets` fails when any required asset is missing or has the wrong dimensions.

- `/site.webmanifest` is prerendered and reads its metadata from the PageSpec.

- Fonts are installed locally under `public/fonts` by the sanctioned materializers. Remote Google Fonts are downloaded and rewritten to local paths before the worktree exists; generated HTML and CSS must not reference Google Fonts URLs.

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

- `npm run check:security`

- `npm run check:brand-assets`

- `npm run check:code-quality`

- `npm run check:eject-ready`

- `npm run format:check`

### Clean Astro output

- Static Astro is the default. React is only for interactive islands; never hydrate display-only content and never use `client:only` for SEO-relevant content.

- No `set:html`, inline scripts or inline event handlers. JSON-LD script data is the only `set:html` exception.

- Local images use `astro:assets` `Image`. Keep semantic landmarks, labels and typed component props.

- `npm run check:code-quality` blocks comments, non-English identifiers, `px`, extra CSS files, inline styling, inline scripts, `set:html`, `client:only` and arbitrary values that duplicate a canonical utility or `@theme` token. It resolves class strings in `class`, `className`, `class:list`, `cn`, `clsx` and equivalent helpers, keeps variants and negatives, and reports non-canonical arbitrary values as warnings. Copy files (`src/static-data/site-content.ts` and localized equivalents) are excluded from these text checks.

## Test reliability

- Navigate with Playwright `page.goto` and wait for `domcontentloaded`. Use `waitForFonts` or `waitForVisualStability` when typography or screenshots depend on fonts.

- Do not change the UI to make a test pass. Fix the test or the implementation instead.

- Update visual baselines only when the UI change is intentional and reviewed.

## Visual regression

- Every new section must ship a Playwright visual snapshot in `tests/project/visual/<section>.spec.ts`, tagged `@visual`, covering desktop, tablet, and mobile.

- The visual gate also verifies every text extracted into the design manifest appears in the built section. Missing text fails even when the pixel diff is within tolerance; truncation is a warning unless `data-truncate-allowed` is set. Never remove visible text because a prototype screenshot crop hid it.

- The snapshot is part of the section's acceptance criteria; update the committed images when the section UI changes.

- Capture against the production preview, never the Astro dev server.

- Use Playwright `page.goto` with a `domcontentloaded` wait and `waitForVisualStability` before screenshots.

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
