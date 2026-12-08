# Workflow Agent Rules

These are the canonical rules for agents working in this repository. The README is the human onboarding guide; the files under `docs/` are the detailed contracts.

## Output format

- When asked for JSON, return ONLY valid JSON. No prose, no markdown fences.

- When a JSON schema or example is provided, follow it exactly.

- Do NOT invent new shapes (for example DOM trees with `type` and `children`). Use only the fields specified in the schema or example.

## Agent roles and write boundaries

| Agent                                                                | May write                                                                                            | Must not write                                                                                                    |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `astro-builder`                                                      | Product components, layouts, pages, section scripts, product assets, SEO/404 code and project tests  | `page-spec.json`, `prototype/**`, `prototype/copy.json`, generated static data, visual baselines outside the task |
| `architecture-refactor` task                                         | Reuse, section boundaries, asset placement and dead-code fixes                                       | Copy, routes, SEO, interactions or visual baselines                                                               |
| `architecture-reviewer`, `seo-auditor`, `qa-reviewer`, `cro-auditor` | Only `.workflow/*-report.json`                                                                       | Product code, tests, copy, PRs                                                                                    |
| `remediation-engineer` on a `remediation` task                       | Product code, tests, assets, styles, Astro/Sanity config, `prototype/copy.json` and `page-spec.json` | Engine, workflow, scripts, package files, other prototype files and direct generated outputs                      |
| `page-spec-generator`                                                | `page-spec.json`                                                                                     | Product code, worktrees, tasks or PRs                                                                             |
| `sanity-integrator`                                                  | Sanity files, media overrides and integration code only when `integrations.sanity` is present        | Sanity dependencies, routes, env vars or schemas in projects without integration                                  |

Auditor tasks are `reportOnly`: they complete without a PR, their reports are preserved under `data/artifacts/<runId>/.workflow` and copied into the final remediation worktree. No audit finding, severity, failure or skipped check blocks the workflow; only a missing or invalid report fails the task contract.

## Repository contracts

- `page-spec.json` v2 is orchestration only: project, design reference, page/section identity, behaviors, project rules, libraries, integrations, SEO, routes and 404. Visible copy lives in `prototype/copy.json` and is materialized into `src/static-data`; never hardcode, duplicate or re-type user-facing strings in components, layouts or tests.

- The builder may read `prototype/**` as read-only evidence and may use its HTML, CSS and JavaScript as a starting reference for structure, spacing, grid, responsive behavior, assets and every visible text block. The delivered code must be rewritten as Astro, Tailwind and TypeScript with product components; never import or serve prototype CSS/JS at runtime, copy visible text outside `src/static-data`, or reference `/prototype/...` in product code.

- `## Rules` in `rules.md` becomes `rules: string[]` in the PageSpec and is sent to every task as `projectRules`. These rules are mandatory. `## Rules` is optional; an empty declared section fails generation.

- Generated outputs `src/config/site.ts`, `src/static-data/pages.ts` and `public/fonts/**` are read-only for agents. Write them only through the sanctioned materializers (`npm run page-spec:generate` for remote font download, `npm run content:materialize` for local font installation). `src/styles/global.css` is generated for theme tokens and fonts, but agents may edit it to add keyframes, animation utilities, base defaults and motion rules; never change its generated `@theme` tokens, `@font-face` rules or top-level imports.

- The engine prepares every worktree before the builder starts: `create-worktree` syncs the prototype media into `src/assets/`, and `materialize-worktree` installs copy, page definitions, site config, fonts, theme tokens and composed icons, validates the brand assets and commits the result to the task branch. Preparation agents never run the materializers themselves. The final `remediation-engineer` may run `npm run content:materialize:force` after changing `prototype/copy.json` or `page-spec.json`. `page-spec:generate` is the only preparation step that stays manual.

- Prototype media is copied into `src/assets/<section>/` or `src/assets/shared/` by the engine (`npm run assets:sync`) when it creates the worktree. Raster images are converted to WebP, while SVG vectors and MP4 videos are copied as-is. Import those local files with `astro:assets`; never glob, import or reference `prototype/` assets at runtime.

- Sanity media lives in `src/assets/sanity/defaults/<page>/<section>/` (seed) and `src/assets/sanity/overrides/<page>/<section>/` (published), described by `src/images/sanity-manifest.json`. All are committed. The promotion replaces only the overrides folder, deletes stale overrides and keeps defaults and the code baseline untouched. `assets:sync` writes defaults only when Sanity is enabled; when Sanity is enabled no raster remains under `src/assets/<section>/` unless the PageSpec `media` entry is `editable: false`, in which case it is a code asset and never enters the registry or the Studio. SVG assets remain code-only.

- A worktree shares the repository `node_modules` through a link only when both checkouts have identical dependency files and the repository tree is current. Tasks that own `package.json` or `package-lock.json` install a private tree, so never run `npm install` or `npm ci` inside a linked worktree. After every merge, `verify-merge` rebuilds the repository tree with `npm ci` when the lockfile changed, and `check:lockfile` fails a task whose manifest and lockfile diverge.

## Architecture and code style

- Use Astro (`.astro`) for static content; React (`.tsx`) only for interactive islands.

- Use Tailwind classes only. Never `<style>` tags or `style=""` attributes.

- Styling priority:
  1. Canonical Tailwind utilities and theme tokens (`@theme`) in `src/styles/global.css`.
  2. Relative units (`rem`, `em`, `%`, `vw`, `vh`, `clamp`) when no canonical utility or token exists.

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

- Separate rendering, copy/i18n, routing, SEO, assets and tests. Do not mix layout markup with SEO metadata or copy lookup.

- Landing sections live in `src/components/sections/<section>/`: keep only `index.astro` at the section root, put rendered subcomponents in `components/`, and put behavior, copy and helper modules in `scripts/`. Do not place other `.astro` files or TypeScript modules at the section root.

- Reusable UI primitives belong in `src/components/ui` and must be reused with variants instead of duplicated markup. `CtaLink` is the canonical link CTA: choose `solid`, `outline` or `text`, with `tone`, `size` and `fullWidth` variants as needed.

- Section media belongs in `src/assets/<section>/`; media shared by more than one section belongs in `src/assets/shared/`. Never keep images, video or fonts under `src/components`.

- Section-specific helpers and subcomponents stay inside the section folder (`scripts/` and `components/`); cross-page behavior goes in `src/scripts`. Do not create `*-styles.ts` modules: keep Tailwind classes in the component or tokens in `src/styles/global.css`.

- Keep files focused and readable. Prefer early returns, explicit names and small helpers over deep nesting.

- Structure by responsibility, not line count. There is no line-count quota: avoid one-function files and modules that mix unrelated state, helpers or behavior. Split when a module has a second reason to change, real reuse or distinct state; keep private helpers with their owner.

- Split behavior scripts by functionality and load each script only where it is needed. Section behavior lives in the section's `scripts/`; `src/scripts` is only for cross-page behavior.

- No dead code, unused exports, commented-out code or duplicated markup.

- Product code has no comments in `src/components`, `src/layouts`, `src/pages`, `src/scripts`, `src/static-data`, `src/config`, `src/i18n`, `src/styles`, `tests/project` or `tests/utils`. Use self-explanatory English names instead.

- Identifiers, variables and functions are English and semantic.

- Use explicit types at boundaries; avoid `any` when a precise type exists.

- Tests use shared helpers and derive expected copy from `src/static-data` or fixtures, never literal strings.

## Copy and i18n

- Single-locale copy lives in `src/static-data/site-content.ts`; multi-locale copy lives in `src/static-data/<locale>/site-content.ts`. Do not create `src/i18n/sections` or a `copyFromSpec` runtime layer. Public pages read `src/static-data` directly and never fetch Sanity during the build. The preview route reads drafts through a preview-only resolver that validates allowlisted values and falls back to static copy. Components must never query Sanity directly.

- Multi-locale routing lives in `src/i18n/{routing,locale,content}.ts`; single-locale projects have no `src/i18n`. Do not create `page-spec.ts`, per-locale copy modules or a parallel copy registry; copy lives in `src/static-data`.

- Single-locale projects have no `src/i18n`, no locale-prefixed routes and no hreflang.

- Multi-locale projects use Astro native i18n for routing only: the default locale is unprefixed and others use `/pt-br/...`. Copy stays in `src/static-data/<locale>/site-content.ts`. Never duplicate both languages in the DOM or swap copy on the client.

- Tests in `tests/project/` derive expected copy from `src/static-data` or test fixtures, never from literal strings or `page-spec.json`.

- If a required copy key or field is missing, report it instead of inventing copy. Copy changes belong in `prototype/copy.json` and `src/static-data`; structure, routes and SEO changes belong in `page-spec.json`. Sanity is preview-only: edits are rendered at `/preview` and become public only after the copy is updated in code and a new build runs.

- `check:code-quality` excludes `src/static-data/site-content.ts` and `src/static-data/<locale>/site-content.ts` from copy-text rules (`px`, English identifiers, comment markers inside copy strings). Real code in `src/static-data/types.ts`, `pages.ts` and other product modules is still scanned.

## Multi-page and integrations

- Landing pages use `content.sections`. Institutional sites set `project.siteType` to `"institutional"` and define `content.pages`.

- Each page has a unique `id`, a `path`, a `name`, its own `sections` and optional page-level `seo`. Every page path must appear in `acceptance.routes`, and the set must include a page with path `/`.

- Multi-page tasks are tagged `[page:<pageId>] [section:<sectionId>]`. Page-scoped components live under the page id (for example `src/components/about/hero/`). Copy keys are resolved from `src/static-data` and may be nested by page and section.
- Multi-page is optional: a landing has one `index` page and no page-specific tasks. The Sanity document uses `pages: { <pageId>: { sections } }`; landing has only `pages.index`, and `content.pages` adds one entry per page.
- All repository artifacts are English: folders, files, docs, workflows, jobs, schemas, fields, envs, commits, tests and logs.

- Sanity is opt-in: integration is allowed only when `integrations.sanity` is present in the PageSpec. Without it, do not add Sanity dependencies, imports, environment variables, schemas or queries. When enabled, Sanity is a preview-only layer for allowlisted copy: the public build always renders `src/static-data`, `/preview` renders drafts, and publishing in the Studio does not change the public site until the copy is updated in code and a new build runs. It must not control page structure, routes, SEO, layout, links or technical settings.

- With Sanity enabled, add `@sanity/client` and, when preview is on-demand, `@sanity/preview-url-secret` to `libraries.allowed`, install them in the worktree, and read drafts server-side through a preview-only resolver. Validate Sanity responses against the PageSpec allowlist and fall back to the static-data copy for missing or invalid values. Seed the Studio with the current site copy so editors compare against the live baseline. Read credentials from environment variables only. Never commit tokens, expose them to the client or query Sanity directly from components.

- CTA labels and navigation labels are fixed in code. Only a CTA destination (`href`) is editable in the Studio. A section exposes a CTA only when the prototype shows one; never synthesize a CTA for layout symmetry. `CtaLink` renders `data-cta`, and `check:cta` fails on extra or missing CTAs compared with the design manifest.

- Contact values such as phone, email and Instagram are explicit editable fields with their own destination. Never resolve contacts by matching a label or by scanning a navigation array.

- Each section document uses its own schema type with editable fields at the document root. No `content` wrapper, no visible or hidden `pageId`/`sectionId` fields, and the document title/subtitle must name the section and page.

- Every editable text field relies on stega, and every editable non-text field must carry `data-sanity` created with `createDataAttribute` (`id`, `type`, `path`). CTA destinations, pricing plan destinations and images are the required cases; the `/preview` route builds the attribute map and components add it only in preview. Every editable element must be selectable in Presentation and open the section document in the left pane.

- General visible content is explicit and editable: section titles, class format titles, instructor names/roles, pricing plan names, amounts and periods live in dedicated copy fields and Studio fields. `texts` is design evidence only and must never define visible copy. CTA labels and internal navigation links are the only fixed text. Images are editable only when the PageSpec/media registry declares them `editable: true`.

- Draft preview follows `docs/sanity-preview.md`. It is on-demand only: every public page stays prerendered and reads `src/static-data`, `output` stays `"static"`, and only the preview route sets `prerender = false`. The deployment host comes from `deployment.adapter`; never hardcode a host, adapter or platform API. When `integrations.sanity` is present, `preview.mode` is `"on-demand"`; `"build"` is only for static hosts. `/preview` and `/admin` render `noindex` and are never linked from production pages or listed in the sitemap. Only the preview route reads Sanity. The Studio mints a short-lived `sanity.previewUrlSecret`; the enable route validates it with `validatePreviewUrl` and the read client, then exchanges it for a cookie scoped to the preview path. `SANITY_PREVIEW_SECRET` is a single-owner fallback used only to sign the session, and the cookie sets `Secure` only on HTTPS. The preview page mounts `@sanity/visual-editing` `VisualEditing` client-only and the preview client enables stega so the overlay connects without console errors. Stega-encoded strings must be cleaned with `@vercel/stega` before measuring, comparing or splitting them, then the encoded suffix must be rendered intact. The preview composes one section document per section. Never add preview artifacts without `integrations.sanity`.

- When `integrations.sanity` is present, `/admin` and `/preview` are mandatory. `/admin` mounts the embedded Studio through `@sanity/astro` in hash mode, stays prerendered, renders `noindex`, sets `no-store` and is never linked publicly. The project owns `/admin`: suppress the Studio route that `@sanity/astro` injects so a single static route exists. The Studio structure groups one folder per page and one dedicated schema type per section with `_id <pageId>.<sectionId>`; no single `siteContent` mega-document is allowed, and section fields render flat at the document root. Content Releases, scheduled drafts and scheduled publishing follow `integrations.sanity.releases` (default `false`); when disabled, the Releases tool, release menu and schedule actions are absent while the drafts and published perspectives remain. The top create-new control is hidden and document creation is blocked with `document.singletons` and `newDocumentOptions`; destructive document actions (`delete`, `unpublish`, `unpublishVersion`, `duplicate`) are filtered while `discardChanges` stays available; a Publish status tool registered last in `tools` polls the status document and stays available across dialogs and tools. `sanity.studio.css` at the repository root hides the create button, shows a pointer cursor on enabled Studio buttons, and is loaded only by `/admin`; public pages keep `src/styles/global.css` as their only stylesheet. The deployment status document is labelled "Deploy status". Seed the Studio with the current site copy (`initialValue` plus an import action) so editors compare against the live baseline; the import action applies the copy to the published document and to the draft when one exists, and the seed clears the section drafts, so the drafts perspective never shows content older than the published baseline. Only a static host may select `build` instead of the default `on-demand`. A missing `/admin` is a blocking integration error, never an acceptable deviation.

- The Studio, preview, public build and tooling resolve the Sanity project id and dataset from `PUBLIC_SANITY_PROJECT_ID`/`PUBLIC_SANITY_DATASET` or `SANITY_PROJECT_ID`/`SANITY_DATASET`, with the PageSpec datasets as fallback. `astro.config.mjs` loads `.env` before registering the integration; server modules use a loader that works in both `astro dev` and `astro build`. Never hardcode a dataset, and never let development and production share one.

- Preview is mandatory before publishing in every environment. `integrations.sanity.publish.mode` selects manual or auto publish. Auto publish triggers the relay, promotion, tests, build, bot commit and deploy; manual publish promotes in a PR. In development the built-in publish action is replaced on localhost: it publishes the document, calls the relay, and shows live deployment steps without commit or deploy. Production keeps the built-in publish and the webhook. `DEPLOY_ENABLED=false` blocks production until enabled and the deploy workflow never triggers on push. The status document must expose `mode`, `step`, `progress` and `steps[]`, with a clear friendly failure reason plus technical detail, and the Studio summary must use colored badges/icons per status. Never spawn `.cmd` files directly: use `process.execPath` with `npm_execpath`, and fall back to `npm` with shell only on Windows when it is unavailable. Development e2e must start its own production preview on a separate port instead of reusing the Astro dev server. The development relay rejects a second publish with `409` while a fresh run is pending and treats a pending run older than 15 minutes as stale. The Presentation preview refreshes in place through the `@sanity/astro` in-place strategy: an autosave morphs fresh preview HTML into the live DOM and patches stega text from the document stream, so the page never reloads and the scroll position survives. The public site stays static and never loads the overlay or the in-place runtime. The preview follows the Studio perspective: drafts shows unpublished edits, published shows the last published documents, and the choice is stored in a preview-scoped cookie so switching the perspective reloads the preview once instead of showing draft content under published. Internal anchor links in the preview scroll without changing the URL or reloading: a preview-only history adapter publishes pathname and search without the hash, and a preview-only click handler prevents default for hash links. Preview image overrides update live: preview media URLs carry the asset ref and the section revision, the preview media endpoint serves the document ref while honoring the requested ref when the client revision matches, SiteImage marks preview images with `data-preview-media-slot`, and a preview-only `usePresentationQuery` component updates `src` and `alt` as drafts change, so a saved or discarded draft re-fetches the image. A preview-only draft watch polls the section draft ids and reloads when a draft disappears, so discarding or publishing a draft reverts the preview even when Presentation drops the refresh. In the published perspective the preview reloads once when a section revision changes, so a publish updates text and images automatically.

- `deployment.pipeline: "github-actions"` means the engine only generates the pipeline; it never deploys. `ci.yml` runs the gates only for `deployment.productionBranch` on push and pull request, plus `workflow_dispatch`; test and development branches never trigger GitHub Actions. `deploy.yml` never triggers on push: it runs only on `workflow_dispatch` and, with auto publish, on `repository_dispatch` (`sanity-publish`). The deploy job is gated by the repository variable `DEPLOY_ENABLED`, is skipped cleanly while the switch is off, and a publish received while off writes `deploymentStatus: disabled` instead of leaving it queued. It queues runs with one concurrency group, runs under the `production` environment, checks committed media with `sanity:media:check`, builds once with `vercel build`, mirrors `public/_headers`, creates a preview deployment, smokes it, commits promoted files with the bot when auto, promotes with `vercel promote`, smoke-tests production and reports status with `always()`. The relay deduplicates by document `_rev`.

- Sanity content is promoted into code, never read at build time for the `code` model: `npm run sanity:copy:pull` writes `src/static-data`, `npm run sanity:media` writes committed `src/assets/sanity/overrides` plus the manifest, and `npm run sanity:content:pull` runs both with rollback. Defaults live in `src/assets/sanity/defaults`. The public build never calls Sanity. The promotion CLI lives in `src/sanity/cli/**` and must survive `engine:eject`; it must not import `prototype`, `page-spec`, `scripts` or the engine. Media promotion stages and backs up at the repository root (`.sanity-staging`, `.sanity-backup`), outside `src` and ignored by Vite and git, retries transient Windows locks (`EPERM`, `EBUSY`, `EACCES`, `ENOTEMPTY`) and reports a friendly `media_locked` failure when the overrides remain in use. Development image URLs carry the promoted asset revision and the dev `/_image` endpoint responds `no-store`, so a replaced image appears on a normal reload; production keeps content-hashed filenames.

- Image alt is editable in the Studio, required for content slots (1-160 characters, no HTML), empty for decorative slots, and promoted with the image. A replaced or new image requires a new alt; the promotion rejects an unchanged alt after an asset change unless explicitly overridden. The alt field compares the current asset ref with `src/images/sanity-manifest.json` and shows an English message under Alt text until the alt changes. Every editable field follows the same inline validation pattern: required/min/max with explicit English messages for HTML, contact, amount, period and counts; arrays use min/max equal to the baseline and media slots require their asset. `sanity:media:check` validates the manifest offline in CI.

- Relay routes live under `src/pages/api/sanity/`, are on-demand, secret-protected and `no-store`. They exist only for auto publish. The status document, banner, menu item and the development publish action come from the editorial status task. Development-only status reporting is disabled in production builds. Secrets are documented by name only and never committed; development envs live in `.env`, deploy envs/secrets in GitHub Actions and Vercel.

- Sections without `boundingBox` are skipped by the visual gate. The behavior gate runs the e2e suite so every route can be covered.

- Every path listed in `acceptance.routes` must have a Playwright e2e test; institutional sites cannot rely on the home route only.

## Task planning and gates

- Group tasks by vertical slice (hero, social proof, FAQ, form), not by layer.

- Each task must be small enough to produce one reviewable PR.

- Plan production work explicitly when the PageSpec requires it: locale routes, canonical/hreflang, Open Graph, JSON-LD, sitemap/robots, 404, manifest/icons, security headers and cache.

- `astro-builder` implements UI, SEO assets/404 and e2e/visual test code. `architecture-reviewer`, `seo-auditor`, `qa-reviewer` and `cro-auditor` are read-only auditors that write only `.workflow/*-report.json`. Auditor tasks are `reportOnly`: they complete without a PR, and their reports are preserved under `data/artifacts/<runId>/.workflow`.

- After `e2e-and-gates`, the plan runs a bounded `architecture-refactor` task and then an independent `architecture-audit`, before SEO, QA and CRO. The refactor may only address reuse, section boundaries, asset placement and dead code; it must not change copy, routes, SEO, interactions or visual baselines. The four audits only report: their findings never block the workflow and are copied into the final `remediation` worktree. The `remediation-engineer` task consumes the reports, fixes every finding — including copy and PageSpec findings through the materializers — reruns the gates, and completes without a PR when nothing needs fixing. Only a missing or invalid audit report, or a workflow/engine failure, stops the run.

- Tests must never change the UI to satisfy an assertion. Fix the test or the implementation instead.

## Production requirements

- When the last task completes, `npm run engine:resume` and `npm run engine:finalize` print the production setup checklist: the GitHub secrets, GitHub variables, Vercel environment variables, manual steps and validation commands required by the project variant. The checklist never prints secret values and never deploys. `npm run production:setup` prints it on demand. `engine:finalize` generates the design manifest with `npm run design:manifest` when `.workflow/design-manifests/index.json` is missing and `prototype/` exists, before `check:motion`.

- `engine:eject` removes the workflow, including `docs/`, `AGENTS.md`, `opencode.json`, `.vscode/` and the brand maintenance scripts; it adds `AGENTS.md` to `.gitignore` and rewrites `ci.yml` and `deploy.yml` to product-only steps. The rewritten `README.md` is the product manual and must summarize the Studio, preview, publishing, media and production setup commands that previously lived under `docs/`.

### SEO

- `title`, `description`, `canonical` and `robots` come from the PageSpec.

- Emit reciprocal `hreflang` alternates on every indexable locale route.

- Open Graph and Twitter cards use an absolute 1200x630 image (`/og.png`) and `summary_large_image`.

- Publish structured data: `Person`, `WebSite` and `ProfilePage`, derived from the PageSpec.

- `/sitemap.xml` includes every indexable locale URL with `xhtml:link` alternates.

- `/robots.txt` allows crawling and points to the absolute sitemap URL.

- The 404 page is localized, uses `noindex,follow`, and emits no canonical or hreflang.

### Assets

- Keep `favicon.ico`, `favicon.svg`, `apple-touch-icon.png` (180x180), `icon-192.png`, `icon-512.png`, `site.webmanifest` and `og.png` (1200x630).

- `favicon.ico`, `favicon.svg` and `og.png` are provided manually and are never generated. Regenerate only the composed icons with `npm run generate:icons`; `npm run check:brand-assets` fails when any required asset is missing, has the wrong dimensions, or introduces a background that the favicon does not declare.

- Composed icons must follow the prototype identity exactly. Never recolor the favicon, never substitute `site.themeColor` or another brand color for its own background, and never add decorative elements. The generator reuses only a full-bleed background already present in `public/favicon.svg`, keeps the original glyph colors, and preserves contrast; when the favicon has no full-bleed background, the icon stays transparent.

- `/site.webmanifest` is prerendered and reads its metadata from the PageSpec.

- Fonts are installed locally under `public/fonts` by the sanctioned materializers. Remote Google Fonts are downloaded and rewritten to local paths before the worktree exists; generated HTML and CSS must not reference Google Fonts URLs.

- Content media lives in `src/assets/<section>/` or `src/assets/shared/`. Raster images are WebP, vectors stay SVG and source video stays MP4; `npm run assets:sync` converts prototype raster images and copies SVG and MP4 unchanged.

- `src/assets/sanity/defaults/<page>/<section>/` holds the committed seed written by `assets:sync`; `src/assets/sanity/overrides/<page>/<section>/` holds the committed overrides promoted by `npm run sanity:media`. Neither is edited by hand. Managed media is WebP for images and MP4 for enabled video only; never store managed media under `public/media` or `public/sanity`.

- SVG assets are brand and design code: they are never uploaded to Sanity and never editable in the Studio. Video overrides are opt-in per project through `integrations.sanity.media.video` (default `false`; MP4/H.264, maximum 50 MB).

- The public CSP keeps `img-src 'self'` and `media-src 'self'`; only `/preview` may load `cdn.sanity.io` for drafts. Never weaken the public policy for a media override.

- `npm run check:media` validates defaults, overrides and the manifest, fails on orphan or missing files, and warns on legacy raster sources; `npm run sanity:media:check` is the offline product check used by CI; `npm run sanity:assets:orphans` and `npm run sanity:assets:prune` are manual maintenance commands for Sanity storage and never run in a build or deploy.

### Security and caching

- Preserve `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options`.

- CSP is generated by Astro `security.csp` with hashes for inline scripts/styles. Never add `'unsafe-inline'` to `script-src`.

- Cache policy: HTML `no-cache`; hashed assets `public, max-age=31536000, immutable`; fonts `public, max-age=604800`.

- Do not weaken CSP or security headers to make a test or a third-party script work.

### Deployment

- DNS, host, HTTPS and the `www` redirect are manual and happen after the projects/CTA work.

- When deploying to a static host, move the locale redirect and security headers from middleware to the host configuration.

- Keep `page-spec.json` (`project.baseUrl`, `seo.canonical`, `seo.ogImage`, `notFound`) as the deployment source of truth.

### Clean Astro output

- Static Astro is the default. React is only for interactive islands; never hydrate display-only content and never use `client:only` for SEO-relevant content. The only allowed `client:only` is `PreviewVisualEditing` inside `src/pages/preview`, because the Sanity overlay needs the browser and the route is `noindex`.

- No `set:html`, inline scripts or inline event handlers. JSON-LD script data is the only `set:html` exception.

- Local images use `astro:assets` `Image`. Keep semantic landmarks, labels and typed component props.

- Every animation evidenced in the prototype (`@keyframes`, `data-reveal`, `data-drift`, transitions) must be extracted into the design manifest and implemented. Reveals and drifts stay gated so content is visible without JavaScript, and every motion has a `prefers-reduced-motion` fallback. Never ship a section with a prototype animation omitted.

- Every absolute external `http(s)` link opens in a new tab, sets `rel="noopener noreferrer"` and announces the new tab to assistive technology. Same-origin links, `mailto:` and `tel:` stay in the same tab unless a rule says otherwise. `npm run check:links` enforces this on the built HTML.

- `npm run check:code-quality` blocks comments, non-English identifiers, `px`, extra CSS files, inline styling, inline scripts, `set:html`, `client:only` outside `src/pages/preview` and arbitrary values that duplicate a canonical utility or `@theme` token. It resolves class strings in `class`, `className`, `class:list`, `cn`, `clsx` and equivalent helpers, keeps variants and negatives, and reports non-canonical arbitrary values as warnings. Copy files (`src/static-data/site-content.ts` and localized equivalents) are excluded from these text checks.

## Commands agents must run

Production gates, in order:

```bash
npm run lint
npm run typecheck
npm run build
npm run test:unit
npm run test:integration
npm run test:e2e
npm run check:imports
npm run check:integrations
npm run check:routes
npm run check:security
npm run check:motion
npm run check:cta
npm run check:links
npm run check:brand-assets
npm run check:code-quality
npm run check:lockfile
npm run check:media
npm run check:environment
npm run check:pipeline
npm run check:eject-ready
npm run format:check
```

Maintenance commands:

| Command                                   | What it does                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run format`                          | Formats code, tests, docs and configs with Prettier.                                          |
| `npm run generate:schema`                 | Regenerates `page-spec.schema.json` from the Zod schema.                                      |
| `npm run generate:icons`                  | Composes `apple-touch-icon.png`, `icon-192.png` and `icon-512.png` from `public/favicon.svg`. |
| `npm run design:verify`                   | Validates the prototype package.                                                              |
| `npm run design:manifest`                 | Extracts a design manifest from a prototype page.                                             |
| `npm run design:capture`                  | Captures prototype screenshots and manifests.                                                 |
| `npm run check:integrations`              | Verifies that Sanity and preview artifacts only exist when declared.                          |
| `npm run check:routes`                    | Fails when `src/pages` serves a route outside `acceptance.routes`.                            |
| `npm run check:cta`                       | Compares built CTAs with the prototype CTA inventory; extra or missing CTAs fail.             |
| `npm run check:localization`              | Checks localized routes and copy.                                                             |
| `npm run check:handoff`                   | Validates the task handoff report.                                                            |
| `npm run check:ai-traces`                 | Checks AI trace artifacts.                                                                    |
| `npm run suggest:tailwind -- "<classes>"` | Resolves a class string to canonical Tailwind utilities.                                      |
| `npm run engine:status`                   | Shows the status of the latest runs.                                                          |
| `npm run engine:plan`                     | Prints the expected plan against the existing tasks without running the workflow.             |
| `npm run engine:plan:repair`              | Repairs done task contracts from the current PageSpec before a rerun.                         |
| `npm run engine:list-runs`                | Lists stored workflow runs.                                                                   |
| `npm run engine:finalize`                 | Runs the final gates before release.                                                          |
| `npm run engine:eject:dry-run`            | Shows what the eject would remove or rewrite.                                                 |
| `npm run engine:eject:confirm`            | Removes the workflow from the project.                                                        |
| `npm run workflow:doctor`                 | Diagnoses workflow and environment problems.                                                  |
| `npm run validate:skills`                 | Validates the installed skills.                                                               |
| `npm run pilot:deterministic`             | Runs the deterministic pilot integration tests.                                               |
| `npm run smoke:acp`                       | Smoke-tests the ACP agent connection.                                                         |
| `npm run smoke:acp-mode`                  | Smoke-tests ACP mode selection.                                                               |
| `npm run smoke:workflow`                  | Smoke-tests the workflow start path.                                                          |
| `npm run smoke:worktree`                  | Smoke-tests worktree creation.                                                                |
| `npm run smoke:worktree:orca`             | Smoke-tests the Orca worktree adapter.                                                        |
| `npm run smoke:resume-workflow`           | Smoke-tests resuming a suspended run.                                                         |

## Test reliability

- Navigate with Playwright `page.goto` and wait for `domcontentloaded`. Use `waitForFonts` or `waitForVisualStability` when typography or screenshots depend on fonts.

- Do not change the UI to make a test pass. Fix the test or the implementation instead.

- Update visual baselines only when the UI change is intentional and reviewed.

## Visual regression

- Every new section must ship a Playwright visual snapshot in `tests/project/visual/<section>.spec.ts`, tagged `@visual`, covering desktop, tablet and mobile.

- The visual gate also verifies every text extracted into the design manifest appears in the built section. Missing text fails even when the pixel diff is within tolerance; truncation is a warning unless `data-truncate-allowed` is set. Never remove visible text because a prototype screenshot crop hid it.

- The snapshot is part of the section's acceptance criteria; update the committed images when the section UI changes.

- Capture against the production preview, never the Astro dev server.

- Use Playwright `page.goto` with a `domcontentloaded` wait and `waitForVisualStability` before screenshots.

- Reveal each `[data-reveal]` and `[data-drift]` target with `scrollIntoView({ block: "center" })` and await its `is-revealed`/`is-drifted` class before scrolling to the next target. Never assert a target after scrolling it out of the viewport: `IntersectionObserver` state is coalesced per frame, so a target that entered and left between frames never receives the class.

- Never change the UI to make a snapshot or an assertion pass. Update the baseline only when the UI change is intentional.

## CRITICAL: Load `mastra` skill first

Load the `mastra` skill BEFORE any Mastra work. Never rely on cached knowledge — APIs change between versions.

## Rules

- Register all agents, tools, workflows and scorers in `src/mastra/index.ts`.

- Use the `dev` and `build` scripts from `package.json` instead of running `mastra dev` or `mastra build` directly.

- Agent behavior lives in `.opencode/agents` and `.opencode/skills`; keep workflow prompts short and step-local instead of maintaining a second rules module.

## Resources

- [Mastra Documentation](https://mastra.ai/llms.txt)

- [Skills Discovery](https://mastra.ai/.well-known/skills/index.json)
