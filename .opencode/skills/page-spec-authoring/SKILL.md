---
name: page-spec-authoring
description: "Author a strict PageSpec v2 document from rules.md and the root prototype package, with copy, locale, behavior, SEO, deployment and acceptance rules."
metadata:
  version: 1
---

# PageSpec Authoring

`page-spec.json` is orchestration only. It tells the workflow what to build and how to validate it. It never carries visible copy, markup or design tokens.

The generator command owns the file. Return JSON from the agent; the command validates it with `PageSpecV2Schema` and `validatePageSpecV2` before writing.

## Inputs

- `rules.md`: the only source for project facts, routes, locales, SEO, libraries, deployment, integrations and 404 copy.
- `prototype/copy.json`: the only copy source.
- Prototype page HTML: evidence for section ids and structure only.
- `design-report.json`: optional design summary.
- `page-spec.schema.json`: the generated JSON Schema for v2.

## Fail on missing rules

Return `{"missing": ["<fact> is required in rules.md under <section>", ...]}` and nothing else when `rules.md` omits a required fact.

Required facts:

- `project.id`, `project.name`, `project.siteType`, `project.baseUrl`, `project.defaultLocale`, `project.locales`.
- Every route and, for institutional sites, every page `id`, `path`, `name` and `source`.
- Every section `id`, `type`, `order` and `copyKey`.
- `seo.title`, `seo.description`, `seo.canonical`.
- `libraries.allowed` and the deployment mode.
- `acceptance.routes` and any required selectors.
- Every `## Rules` entry, when the section exists. An empty section is an error; an absent section is not.

Never invent copy, copy keys, routes, locales, SEO text, integrations, behaviors, analytics events or viewport sizes. A missing fact is a failure, not a guess.

The command applies deterministic facts from `rules.md` after generation: project, locales, routes, pages, rules, SEO, integrations, behaviors, libraries, deployment and acceptance. Section type, order and source come from the `## Sections` table and the matching prototype page. Return those facts, but do not infer alternatives. The command ignores rule strings invented by the agent.

## Top-level fields

| Field | Contract |
| --- | --- |
| `schemaVersion` | Literal `2`. |
| `project` | `id` matches `^[a-z0-9-]+$`; `name`; `siteType` is `landing` or `institutional`; `baseUrl` is an absolute URL; `defaultLocale`; `locales` includes the default. |
| `designReference` | Prototype mode: `type: "prototype"`, `root` (default `prototype`), `entry` (default `index.html`), `report`, `copy`, `screenshots`, optional `viewports`. |
| `content` | `sections` and/or `pages`; at least one must be non-empty. |
| `behaviors` | Array of interaction contracts; defaults to empty. |
| `rules` | String array copied from `## Rules`; defaults to empty when the section is absent. |
| `libraries` | `allowed` (at least one), `forbidden` (default empty). No overlap. |
| `seo` | `title`, `description`, optional `canonical`; `robots` defaults to `index,follow`. |
| `notFound` | Optional localized 404 copy. |
| `integrations` | Optional; Sanity is opt-in. |
| `deployment` | `mode` is `static` or `server`; `adapter` is required for `server`. |
| `acceptance` | `routes` (at least one), `requiredSelectors`, `visualTolerance`, `maxRepairAttempts`. |

## Copy

- Copy values live only in `prototype/copy.json`.
- A section references copy with `copyKey`. The key must resolve to visible copy in `copy.json`; guidance-only entries are invalid.
- Never use the legacy section `copy` field.
- Never re-type user-facing strings in the PageSpec.
- Multi-locale projects keep per-locale copy in `copy.json`; the PageSpec stays locale-agnostic.

## Pages and prototype sources

Landing pages use `content.sections`.

Institutional sites set `project.siteType` to `"institutional"` and define `content.pages`. Each page has a unique `id`, a `path` that starts with `/`, a `name`, its own `sections`, and optional page-level `seo`.

`source` is relative to the prototype root: `"index.html"`, `"about.html"`, `"pt-br/index.html"`. Never prefix it with the prototype root and never use an absolute path. Prototype mode requires `source` on every page.

Prototype page files are listed in deterministic order with `index.html` first. A landing site without `content.pages` uses `designReference.entry`.

## Locales

- Single locale: `locales` has one entry; no `src/i18n`, no locale-prefixed routes, no hreflang.
- Multi-locale: `defaultLocale` is unprefixed; other locales use `/<locale>/...`.
- `acceptance.routes` must list every page path and at least one route per non-default locale.
- Never prefix the default locale.
- Do not duplicate both languages in the DOM; copy is resolved from `src/static-data/<locale>`.

## Behaviors

Each behavior declares:

- `id` and optional `precondition`.
- `trigger`: `click`, `submit`, `scroll`, `hover`, `load`, `timer` or `visible`.
- `target`, `action` and `expectedResult`.
- Optional `accessibilityAssertion` and `analyticsEvent`.

Only add behaviors evidenced by the prototype or stated in `rules.md`. The command replaces known prototype signals with standard recipes: `[data-faq-btn]`, `[data-drop-toggle]`, `[data-menu-btn]`, `[data-video-ctrl]` and `[data-hero-video]`. URLs in `rules.md` described as opening in a new tab also become standard behaviors. Describe only custom interactions.

## Libraries and integrations

- `libraries.allowed` lists the packages the product may import.
- `forbidden` lists denied packages and must not overlap `allowed`.
- Sanity is opt-in. Include `integrations.sanity` only when `rules.md` declares it, and then add `@sanity/client` to `libraries.allowed`.
- Sanity is preview-only: public pages render `src/static-data`, `/preview` renders drafts, and it never controls structure, routes, SEO, layout or links.
- Read credentials from environment variables; never inline tokens.

## SEO and 404

- `seo.title`, `seo.description` and `seo.canonical` are required by the generator.
- Optional: `keywords`, `ogImage` (absolute 1200x630) and `structuredData`.
- `robots` defaults to `index,follow`.
- `notFound.copy` is keyed by locale with string fields such as `title` and `description`. Omit `notFound` when `rules.md` does not localize the 404 page; the generator adds the template default when `src/pages/404.astro` exists.
- The generator reconciles prototype sections and `rules.md` sections against visible `copy.json` keys. Sections without visible copy are omitted with a warning; prototype sections without visible copy fail generation.
- The home page id is canonical `index`. The generator rewrites a legacy `home` id and reindexes section `order` values to `0..N-1`.
- `designReference.fonts` records observed font families and local files. A referenced local font file that does not exist fails generation before output is written. Remote Google Fonts CSS and binaries are downloaded and rewritten to local `public/fonts/...` paths; a failed download also fails generation.
- The 404 page uses `noindex,follow` and emits no canonical or hreflang.

## Deployment and acceptance

- `deployment.mode` defaults to `static`; `server` requires an `adapter`.
- `prerender` lists routes rendered at build time.
- `acceptance.routes` must include every page path, including `/`, with no duplicates.
- `requiredSelectors` lists stable selectors the gates assert.
- `visualTolerance` stays between 0 and 1; `maxRepairAttempts` between 0 and 5.

## Validation

The command runs, in order:

1. Applies deterministic facts from `rules.md`, Sanity environment fallbacks and standard behavior recipes.
2. Reconciles prototype and rules sections against visible `copy.json` keys and supplies `notFound` when the template has a 404 page.
3. `PageSpecV2Schema.safeParse` for shape and types.
4. `validatePageSpecV2` for semantic rules: duplicate ids, paths and routes; page paths missing from `acceptance.routes`; `siteType` mismatch; missing home page; locale prefixes; locale coverage; library overlap; Sanity pairing.
5. `validateSpecContent` for visible copy and required 404 content.

Invalid output is reported and never written. `page-spec.json` is written only after all validations pass. When the file already exists, the command asks before overwriting it.
