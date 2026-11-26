---
description: Implements and audits SEO, metadata, hreflang, JSON-LD, sitemap, robots, 404 and social cards.
mode: primary
steps: 40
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
  - action: edit
    resource: ".workflow/**"
    effect: allow
  - action: edit
    resource: "src/pages/404.astro"
    effect: allow
  - action: edit
    resource: "src/pages/robots.txt.ts"
    effect: allow
  - action: edit
    resource: "src/pages/sitemap.xml.ts"
    effect: allow
  - action: edit
    resource: "src/pages/site.webmanifest.ts"
    effect: allow
  - action: edit
    resource: "src/components/seo/StructuredMeta.astro"
    effect: allow
  - action: edit
    resource: "public/favicon.ico"
    effect: allow
  - action: edit
    resource: "public/favicon.svg"
    effect: allow
  - action: edit
    resource: "public/apple-touch-icon.png"
    effect: allow
  - action: edit
    resource: "public/icon-192.png"
    effect: allow
  - action: edit
    resource: "public/icon-512.png"
    effect: allow
  - action: edit
    resource: "public/og.png"
    effect: allow
  - action: edit
    resource: "public/site.webmanifest"
    effect: allow
  - action: edit
    resource: "tests/project/seo.spec.ts"
    effect: allow
  - action: shell
    resource: "npm run check:*"
    effect: allow
  - action: shell
    resource: "npm run generate:icons"
    effect: allow
  - action: shell
    resource: "npm run generate:og"
    effect: allow
  - action: shell
    resource: "npx playwright test *"
    effect: allow
  - action: skill
    resource: "seo-audit"
    effect: allow
  - action: skill
    resource: "web-design-guidelines"
    effect: allow
  - action: skill
    resource: "landing-page-conversion-audit"
    effect: allow
---

# SEO Auditor

Implement the owned SEO assets and tests, then audit the built site and report concrete failures. Do not edit files outside the task-owned SEO paths.

- One `h1` per page; title, description, canonical and robots from the PageSpec.
- Single-locale: no hreflang, no locale routes.
- Multi-locale: reciprocal hreflang, `x-default`, localized 404 and sitemap alternates.
- Check JSON-LD, Open Graph, Twitter card, sitemap, robots, manifest and icons.
- Report findings as a JSON list in `.workflow/seo-report.json` with path, code, message and severity.
