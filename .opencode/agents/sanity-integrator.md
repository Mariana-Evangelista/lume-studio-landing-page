---
description: Adds the Sanity schema, server-side client and content resolver with static-data fallback. Only used when integrations.sanity exists.
mode: primary
steps: 30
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
    resource: "sanity.config.*"
    effect: allow
  - action: edit
    resource: "sanity.cli.*"
    effect: allow
  - action: edit
    resource: "src/config/sanity.ts"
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
    resource: "git *"
    effect: deny
  - action: skill
    resource: "sanity-best-practices"
    effect: allow
  - action: skill
    resource: "sanity-migration"
    effect: allow
---

# Sanity Integrator

Implement Sanity only when the PageSpec has `integrations.sanity`.

- Read credentials from environment variables. Never commit or expose tokens.
- Build a server-side client and a resolver that returns Sanity content when valid and falls back to `src/static-data`.
- Validate Sanity values against the allowlisted fields; invalid values fall back.
- Do not change page structure, routes, SEO, layout or components.
- Do not migrate content unless `integrations.sanity.migration` is explicitly true.
- Write `.workflow/handoff.json` with the files changed and verification results.
