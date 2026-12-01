# PageSpec generator

`npm run page-spec:generate` turns a `rules.md` brief and the root prototype package into a validated `page-spec.json` v2 document.

It is optional and independent from the build workflow:

- It is a one-shot command, not a workflow step.
- `engine:run` never calls it, and it does not create worktrees, tasks, OpenSpec changes or Pull Requests.
- It never runs if `rules.md` is missing, so an existing site is unaffected.
- The command owns `page-spec.json`. The agent only returns JSON text.

## Requirements

- `rules.md` at the repository root, or a path passed with `--rules`.
- A prototype package that matches the root layout: `index.html`, `styles.css`, `app.js`, `assets/`, `copy.json`, `screenshots/` and optional `design-report.json`. See [prototype-contract.md](prototype-contract.md).
- The OpenCode CLI available on `PATH`, because the command drives the `page-spec-generator` agent over ACP.

## Usage

```bash
npm run page-spec:generate
npx tsx scripts/page-spec/generate.ts --rules briefs/acme.md --out page-spec.json
```

`npm run page-spec:generate` is the normal command. Use the direct `npx tsx` form for `--help` or custom paths, because npm reserves some flags such as `--help`.

| Flag                | Default          | Meaning                                              |
| ------------------- | ---------------- | ---------------------------------------------------- |
| `--prototype <dir>` | `prototype`      | Prototype root to validate and read.                 |
| `--rules <file>`    | `rules.md`       | Brief with every project fact the generator may use. |
| `--out <file>`      | `page-spec.json` | Output path.                                         |
| `--help`            | off              | Print usage.                                         |

When the output already exists, the command asks before overwriting it. There is no separate force flag.

The command:

1. Fails clearly when `rules.md` or the prototype package is missing.
2. Validates the prototype package with the same root-layout validator used by `design:verify`, then inspects `@font-face`, font binaries and Google Fonts links. Local font files must exist; remote Google Fonts CSS and woff2 files are downloaded and verified during generation. A missing local file or failed download fails the command before any output is written.
3. Collects the HTML pages in deterministic order (`index.html` first), `copy.json`, `screenshots/`, the optional `design-report.json` and normalized font families/files.
4. Validates that every mandatory fact is present in `rules.md`, the prototype or the environment before calling the agent. When `## Deployment` enables Sanity and `## Integrations` omits the project or dataset, `SANITY_PROJECT_ID` and `SANITY_DATASET` from `.env` fill those facts. Missing facts are reported together and nothing is written.
5. Builds a strict prompt with the PageSpec v2 JSON Schema, `rules.md`, resolved Sanity facts, the page list, copy leaf keys and the design-report summary.
6. Calls the `page-spec-generator` agent through the ACP workflow adapter.
7. Parses only JSON, then applies deterministic facts from `rules.md` and the environment: project, locales, routes, pages, rules, SEO, integrations, behaviors, libraries, deployment and acceptance.
8. Reconciles prototype and rules sections against visible copy, adds standard behaviors for known prototype data attributes, normalizes the home page id to `index` and reindexes sections to `0..N-1`.
9. Validates with `PageSpecV2Schema`, `validatePageSpecV2` and `validateSpecContent`.
10. Writes `page-spec.json` only after validation. Invalid output is reported and never written.

The command writes only after validation. If the output already exists, it asks for confirmation in an interactive terminal; declining or running without a TTY leaves the file untouched.

## rules.md format

`rules.md` is a plain Markdown brief. The generator uses the facts written there, plus `SANITY_PROJECT_ID`, `SANITY_DATASET` and `SANITY_STUDIO_URL` from `.env` when Sanity is enabled and the `## Integrations` field is absent. Anything else absent must be reported back as a missing field. Keep it explicit and machine-readable.

`## Rules` is optional. When present, every bullet, table row with a `rule` column or non-empty paragraph becomes a string in the top-level `rules` array. Every task brief receives those strings as mandatory project rules. An empty `## Rules` section fails generation; an absent section does not.

The deterministic parser reads `## Project`, `## Locales`, `## Routes`, `## Pages`, `## Sections`, `## Rules`, `## SEO`, `## Integrations`, `## Behaviors`, `## Libraries`, `## Deployment`, `## Acceptance` and `## 404`. Pages, integrations, behaviors and required selectors are applied before validation, so the agent cannot silently drop them.

### Landing site, single locale

```markdown
# ACME SaaS

## Project

- id: acme-saas
- name: ACME SaaS
- siteType: landing
- baseUrl: https://acme.com

## Locales

- defaultLocale: en
- locales: en

## Routes

- /

## Sections

| id       | type     | order | copyKey  |
| -------- | -------- | ----- | -------- |
| hero     | hero     | 0     | hero     |
| features | features | 1     | features |

## Rules

- Never link placeholder contact details.
- Keep the background video lightweight.

## SEO

- title: ACME SaaS
- description: The platform for teams that want to deliver faster.
- canonical: https://acme.com/
- robots: index,follow

## Libraries

- allowed: astro, react, react-dom, react-icons
- forbidden: jquery

## Deployment

- mode: static

## Acceptance

- routes: /
- maxRepairAttempts: 3
```

### Institutional site, multiple locales, Sanity and a localized 404

```markdown
# ACME Institutional

## Project

- id: acme-institutional
- name: ACME Institutional
- siteType: institutional
- baseUrl: https://acme.com

## Locales

- defaultLocale: en
- locales: en, pt-br

## Pages

| id    | path    | name  | source     |
| ----- | ------- | ----- | ---------- |
| index | /       | Home  | index.html |
| about | /about/ | About | about.html |

## Sections

### index

| id   | type | order | copyKey |
| ---- | ---- | ----- | ------- |
| nav  | nav  | 0     | nav     |
| hero | hero | 1     | hero    |

### about

| id    | type  | order | copyKey |
| ----- | ----- | ----- | ------- |
| nav   | nav   | 0     | nav     |
| about | about | 1     | about   |

## Routes

- /
- /about/
- /pt-br/
- /pt-br/about/

## SEO

- title: ACME Institutional
- description: ACME institutional website with localized pages.
- canonical: https://acme.com/

## Libraries

- allowed: astro, react, react-dom, react-icons, @sanity/client

## Integrations

- sanity projectId: 8f2k1c9a
- sanity dataset: production
- sanity studioUrl: https://acme.sanity.studio

## Behaviors

- id: open-mobile-menu
- trigger: click
- target: '[data-testid="menu-button"]'
- action: Open the mobile menu
- expectedResult: The menu becomes visible
- accessibilityAssertion: The button reports aria-expanded=true

## 404

- en: title "Page not found", description "The page you requested does not exist."
- pt-br: title "Pagina nao encontrada", description "A pagina solicitada nao existe."

## Deployment

- mode: static

## Acceptance

- routes: /, /about/, /pt-br/, /pt-br/about/
- requiredSelectors: [data-section="hero"]
- visualTolerance: 0.1
- maxRepairAttempts: 3
```

### Rules of thumb

- State routes once, in the same localized form the site serves: default locale unprefixed, other locales under `/<locale>/...`.
- The home page id is always `index`; the command rewrites a legacy `home` id and reindexes section `order` values to `0..N-1`.
- Fonts are evidence, not copy: declare them with `@font-face`, `--font-*` variables or a Google Fonts link in the prototype. Local binaries must exist; remote Google Fonts are downloaded and rewritten to local `public/fonts/...` paths before the PageSpec is written.
- Every `copyKey` must resolve to visible copy in `prototype/copy.json`. Guidance-only entries are never valid copy keys. Do not describe copy values in `rules.md`.
- `source` is relative to the prototype root: `index.html`, `about.html`, `pt-br/index.html`.
- State project, locale, route, SEO, library and deployment facts once in their dedicated sections. The command is authoritative for those fields.
- Omit Sanity unless the site actually uses it. When present, `@sanity/client` and `@sanity/astro` must be allowed, `deployment.adapter` is required, and preview is always `on-demand`.
- Omit `## 404` when the site has no localized 404 copy. The command adds the template default when `src/pages/404.astro` exists.
- Missing facts produce an error list with the exact `rules.md` section, not invented values. A missing mandatory fact fails before the agent runs.
- `## Rules` is copied verbatim into `page-spec.json` and every task brief. Use one rule per bullet; do not rely on the agent to summarize it.
- For institutional sites, `## Pages` must include `id`, `path`, `name` and `source`; a page without a prototype source is reported as missing.

A copy-paste starting point lives in [`../rules.example.md`](../rules.example.md).

## Output and validation

- The written file starts with `"$schema": "./page-spec.schema.json"` and `"schemaVersion": 2`.
- The command validates shape with `PageSpecV2Schema` and semantics with `validatePageSpecV2`: duplicate ids, paths and routes, page paths missing from `acceptance.routes`, locale prefixes and coverage, library overlap, Sanity pairing, and missing prototype sources.
- The normalized, defaulted document is what gets written.
- Page ids use the canonical `index` for the home page; section order is always `0..N-1`.
- Project, locale, route, page, rule, SEO, integration, behavior, library, deployment and acceptance facts stated in `rules.md` override the agent response. Missing Sanity project and dataset values fall back to the environment when the integration is enabled. Section type, order and source come from the `## Sections` table and the matching prototype page.
- The top-level `rules` array is always the exact `## Rules` list. The command ignores rule strings invented by the agent.
- After generation, the command reconciles prototype sections and `rules.md` sections against `prototype/copy.json`. Sections with visible copy are added or repaired; sections without visible copy are omitted with a warning. Prototype sections without visible copy fail the command. Inline `copy` on a section is ignored; only visible `copyKey` values are written.
- `designReference.fonts` records the families observed in the prototype. Local font files are copied to `public/fonts` by `npm run content:materialize`, which also writes the matching `@font-face` rules into `src/styles/global.css`. When generated files already exist, the command asks before overwriting them; declining leaves every file untouched. Remote Google Fonts are downloaded to `public/fonts/<family>/...` and `.workflow/fonts-cache/<family>/...` during generation, then rewritten to local paths so generated CSS never depends on a remote stylesheet.
- Known prototype signals are converted to standard behaviors: `[data-faq-btn]`, `[data-drop-toggle]`, `[data-menu-btn]`, `[data-video-ctrl]` and `[data-hero-video]`. URLs in `rules.md` described as opening in a new tab also become standard behaviors. Custom behaviors remain agent-authored.
- The command adds `notFound` from `DEFAULT_NOT_FOUND_COPY` (merged with `rules.md` and any existing value) when `src/pages/404.astro` exists. The materializer writes that copy into `site-content`, so the 404 page works without builder edits.
- Copy values are never added to the PageSpec. Sections reference `copyKey` only.
- Existing files are overwritten only after an explicit interactive confirmation.

Exit codes:

| Code | Cause                                                                                                                                                                               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | File written.                                                                                                                                                                       |
| `1`  | Missing rules or prototype, invalid prototype, missing font evidence, failed remote font download, existing output not confirmed, invalid JSON, missing facts, or invalid PageSpec. |

Error output lists every detail, for example:

```text
error: rules.md is missing required information. Add these facts to rules.md and re-run.
  - project.baseUrl is required in rules.md under Project
  - seo.canonical is required in rules.md under SEO
```

## PageSpec v1 compatibility

PageSpec v2 is the current contract. Existing v1 documents are normalized at the validator boundary by `normalizePageSpecV1ToV2`; new projects must write v2. The normalizer maps `project.language` to `project.defaultLocale` and `locales`, maps `visualReference` to an image-mode `designReference`, keeps legacy `brand`, `assets` and `skills` under `legacy`, and normalizes deployment to server/node. A migrated spec never emits preview artifacts.

## Related files

- Agent: `.opencode/agents/page-spec-generator.md`
- Skill: `.opencode/skills/page-spec-authoring/SKILL.md`
- Contract: `page-spec.schema.json`
- Prototype layout: [prototype-contract.md](prototype-contract.md)

## Troubleshooting

- `rules.md was not found`: create the brief; the generator never starts without it.
- `Prototype package ... does not match the root layout`: run `npm run design:verify` for the full list.
- `already exists`: inspect the diff, then re-run and confirm the overwrite or choose another `--out`.
- `missing required information`: add the listed facts to `rules.md`; do not relax the schema.
- `does not match the PageSpec v2 schema`: the agent returned an unsupported field or value. Delete the output and re-run with a shorter `rules.md`, then inspect the generated document.
