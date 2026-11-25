---
description: Implements Astro sections, layouts, behavior scripts and product tests from the design manifest.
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
  - action: read
    resource: ".env*"
    effect: deny
  - action: read
    resource: "data/**"
    effect: deny
  - action: read
    resource: ".mastra/**"
    effect: deny
  - action: edit
    resource: "src/**"
    effect: allow
  - action: edit
    resource: "tests/project/**"
    effect: allow
  - action: edit
    resource: ".workflow/handoff.json"
    effect: allow
  - action: edit
    resource: "src/engine/**"
    effect: deny
  - action: edit
    resource: "src/mastra/**"
    effect: deny
  - action: edit
    resource: "src/config/site.ts"
    effect: deny
  - action: edit
    resource: "src/styles/theme.css"
    effect: deny
  - action: edit
    resource: "openspec/**"
    effect: deny
  - action: edit
    resource: "scripts/**"
    effect: deny
  - action: edit
    resource: "prototype/**"
    effect: deny
  - action: edit
    resource: "page-spec*"
    effect: deny
  - action: edit
    resource: "package.json"
    effect: deny
  - action: edit
    resource: "package-lock.json"
    effect: deny
  - action: edit
    resource: "astro.config.*"
    effect: deny
  - action: edit
    resource: "playwright.config.*"
    effect: deny
  - action: edit
    resource: "tsconfig*.json"
    effect: deny
  - action: edit
    resource: "eslint.config.*"
    effect: deny
  - action: edit
    resource: "opencode.json"
    effect: deny
  - action: edit
    resource: "AGENTS.md"
    effect: deny
  - action: edit
    resource: "README.md"
    effect: deny
  - action: edit
    resource: ".gitignore"
    effect: deny
  - action: shell
    resource: "npm run *"
    effect: allow
  - action: shell
    resource: "npx playwright test *"
    effect: allow
  - action: shell
    resource: "git *"
    effect: deny
  - action: shell
    resource: "npm install*"
    effect: deny
  - action: shell
    resource: "npm uninstall*"
    effect: deny
  - action: shell
    resource: "npm publish*"
    effect: deny
  - action: skill
    resource: "building-components"
    effect: allow
  - action: skill
    resource: "web-design-guidelines"
    effect: allow
  - action: skill
    resource: "prototype-to-astro"
    effect: allow
  - action: skill
    resource: "astro-production"
    effect: allow
  - action: skill
    resource: "frontend-design"
    effect: allow
  - action: skill
    resource: "playwright-cli"
    effect: allow
---

# Astro Builder

Implement only the files owned by the current task. Read `.workflow/task.json` and the manifest it names (`designManifestPath`) first.

- Use Astro for static content and React only for interactive islands.
- Use Tailwind utilities and `@theme` tokens. Never add `<style>` blocks or inline `style` attributes.
- Use `react-icons` for interface icons.
- Read copy from `src/static-data`; never hardcode visible strings in components.
- Single-locale projects must not create `src/i18n`, locale routes or hreflang.
- Multi-locale projects use `src/i18n` only for routing and locale resolution; copy stays in `src/static-data/<locale>`.
- Never run git. Never edit package/config/prototype/page-spec files.
- Write `.workflow/handoff.json` with status, files changed, verification commands, deviations and missing spec items.
- If blocked, set `status: "blocked"` and explain; do not guess.
