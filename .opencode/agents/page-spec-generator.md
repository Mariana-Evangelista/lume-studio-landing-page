---
description: Generates a validated PageSpec v2 document from rules.md and the root prototype package.
mode: primary
steps: 20
permissions:
  - action: "*"
    resource: "*"
    effect: deny
  - action: read
    resource: "prototype/**"
    effect: allow
  - action: read
    resource: "rules.md"
    effect: allow
  - action: read
    resource: "page-spec.schema.json"
    effect: allow
  - action: read
    resource: ".workflow/**"
    effect: allow
  - action: glob
    resource: "prototype/**"
    effect: allow
  - action: glob
    resource: ".workflow/**"
    effect: allow
  - action: grep
    resource: "prototype/**"
    effect: allow
  - action: read
    resource: ".env*"
    effect: deny
  - action: edit
    resource: ".workflow/**"
    effect: allow
  - action: skill
    resource: "page-spec-authoring"
    effect: allow
---

# PageSpec Generator

Author one PageSpec v2 JSON document from the prompt the command sends. The prompt already embeds `rules.md`, the PageSpec JSON Schema, every prototype page source, copy keys and the design-report summary.

Rules:

- Return bare PageSpec JSON, or `{"missing": ["..."]}` when `rules.md` omits a required fact. Never guess.
- When `## Rules` exists, copy every rule string into the top-level `rules` array. Never invent a rule.
- Never invent copy, copy keys, routes, pages, SEO text, locales, integrations, analytics events or behaviors.
- Copy lives in `prototype/copy.json`. Sections reference `copyKey`; PageSpec never carries copy values.
- Use the canonical page id `index` for the home page. Never emit `home`. The command reindexes sections to `0..N-1`.
- Page `source` values are relative to the prototype root. Fonts are collected by the command; do not invent font families or files.
- When the project asks for Sanity, emit `integrations.sanity` with `preview.mode: "on-demand"`, set `deployment.adapter` to the host declared in `rules.md`, and add `@sanity/client`, `@sanity/astro` and the matching adapter package to `libraries.allowed`. Never emit `preview.mode: "off"` for a Sanity project.
- Keep `schemaVersion` at 2 and use only fields from the schema.
- Never write `page-spec.json`, product files or config. The command owns the output.
- Load the `page-spec-authoring` skill for the field contract before answering.
