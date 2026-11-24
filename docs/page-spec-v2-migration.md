# PageSpec v2 migration

PageSpec v2 separates orchestration from product content. The prototype is the design contract, `prototype/copy.json` is the copy source, and `src/static-data` is the product copy location. PageSpec only describes what to build and how to validate it.

v1 remains accepted during the migration. The v2 workflow consumes v2 from Phase 5 onward; until then, v1 is normalized to v2 at the validator boundary.

## v1 to v2 mapping

| v1 field | v2 field | Notes |
|---|---|---|
| `project.language` | `project.defaultLocale` + `project.locales` | Locale is lowercased; `locales` defaults to `[defaultLocale]`. |
| `visualReference` | `designReference` with `type: "image"` | Image mode is legacy; prototype mode is preferred. |
| `brand` | `legacy.brand` | Materialized into `src/config` and `src/styles` later. |
| `assets` | `legacy.assets` | Assets move to `public` or `src/assets`. |
| `skills` | `legacy.skills` | Agent skills move to `.opencode/skills` and task briefs. |
| `content.sections[].copy` | `content.sections[].copyKey` | Copy comes from `prototype/copy.json` and `src/static-data`. |
| `content.pages` | `content.pages` with `source` | `source` is relative to `prototype/artefacts/`. |
| no deployment field | `deployment` | v1 normalizes to `{ mode: "server", adapter: "node" }`; new specs default to static. |

## Minimal v2 shape

```json
{
  "schemaVersion": 2,
  "project": {
    "id": "acme-saas",
    "name": "ACME SaaS",
    "siteType": "landing",
    "baseUrl": "https://acme.com",
    "defaultLocale": "en",
    "locales": ["en"]
  },
  "designReference": {
    "type": "prototype",
    "root": "prototype",
    "entry": "artefacts/index.html",
    "report": "design-report.json",
    "copy": "copy.json",
    "screenshots": "screenshots",
    "viewports": [
      { "name": "desktop", "width": 1440, "height": 1024 },
      { "name": "laptop", "width": 1280, "height": 800 },
      { "name": "tablet", "width": 768, "height": 1024 },
      { "name": "mobile", "width": 375, "height": 812 }
    ]
  },
  "content": {
    "sections": [
      { "id": "hero", "type": "hero", "order": 0, "copyKey": "hero" }
    ]
  },
  "libraries": {
    "allowed": ["astro", "react", "react-dom", "react-icons"],
    "forbidden": ["jquery"]
  },
  "seo": {
    "title": "ACME SaaS",
    "description": "The platform for teams that want to deliver faster.",
    "canonical": "https://acme.com"
  },
  "deployment": { "mode": "static", "prerender": [] },
  "acceptance": { "routes": ["/"], "maxRepairAttempts": 3 }
}
```

## Locale rules

- `locales` must include `defaultLocale` and have no duplicates.
- Single locale: no locale-prefixed routes, no `src/i18n`, no hreflang.
- Multiple locales: the default locale is not prefixed; every non-default locale needs at least one route such as `/pt-br/` or `/pt-br/about/`.

## Validation codes

- `route_invalid`: route does not start with `/`.
- `duplicate_route`: route appears more than once.
- `locale_route_forbidden`: single-locale project has a locale-prefixed route.
- `default_locale_prefix_forbidden`: multi-locale project prefixes the default locale.
- `locale_route_missing`: a non-default locale has no route.
- `duplicate_page_id`, `duplicate_page_path`, `duplicate_section_id`: duplicate identities.
- `page_route_missing`: page path is not listed in `acceptance.routes`.
- `prototype_source_missing`: prototype page has no `source`.
- `library_overlap`: library is both allowed and forbidden.
- `sanity_library_missing`: Sanity is enabled without `@sanity/client`.
- `sanity_not_requested`: `@sanity/client` is allowed without Sanity.

## Migration steps

1. Keep the current v1 spec valid.
2. Add `schemaVersion: 2`, `project.defaultLocale`, and `project.locales`.
3. Move copy to `prototype/copy.json` and replace section `copy` with `copyKey`.
4. Add `designReference`; use `type: "prototype"` when the prototype package exists.
5. Add `deployment`; use `static` unless the project needs a server runtime.
6. Run `npm run test:unit` and `npm run typecheck`.
7. Keep v1 support until the workflow consumes v2 end to end.
