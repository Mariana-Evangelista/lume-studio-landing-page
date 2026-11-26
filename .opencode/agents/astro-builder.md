---
description: Implements Astro sections, layouts, behavior scripts and product tests from the design manifest.
mode: primary
steps: 120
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
  - action: read
    resource: "prototype/**"
    effect: deny
  - action: read
    resource: "page-spec*"
    effect: deny
  - action: read
    resource: "openspec/**"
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
    resource: "src/styles/global.css"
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
    resource: "npm ci*"
    effect: allow
  - action: shell
    resource: "npm install*"
    effect: allow
  - action: shell
    resource: "npm rebuild*"
    effect: allow
  - action: shell
    resource: "npx playwright install*"
    effect: allow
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

- Rewrite the design from the manifest, copy and tokens. Never copy, paste or transcribe prototype HTML, CSS or JavaScript.
- Never read `prototype/**`. Use only `.workflow/task.json`, `.workflow/design-manifest*.json`, `.workflow/design-report.json`, `src/static-data`, and repository source.
- Use Astro for static content and React only for interactive islands. Do not hydrate a component without a real interaction.
- Use Tailwind utilities and `@theme` tokens. Never add `<style>` blocks, inline `style` attributes or additional CSS files; `src/styles/global.css` is the only product CSS file.
- `src/styles/global.css` is generated from the design tokens with `npm run content:materialize`. Never edit it directly. If a tool denies a write, do not retry the same call; use the sanctioned generator or report the denial in the handoff.
- Use relative units (`rem`, `em`, `%`, `vw`, `vh`, `clamp`) and canonical utilities. Never use `px` or arbitrary Tailwind values that contain `px`.
- Never use `set:html`, inline scripts or inline event handlers. Add typed behavior modules under `src/scripts` and import them.
- Write no comments in product code. Use English, semantic identifiers and names.
- Split scripts by functionality and load each one only where it is needed. Keep one responsibility per module; avoid one-function files and mixed unrelated helpers.
- Use `react-icons` for interface icons and `astro:assets` `Image` for local images.
- Read copy from `src/static-data`; never hardcode visible strings in components.
- Single-locale projects must not create `src/i18n`, locale routes or hreflang.
- Multi-locale projects use `src/i18n` only for routing and locale resolution; copy stays in `src/static-data/<locale>`.
- Never run git. Never edit package/config/prototype/page-spec files.
- The workflow installs dependencies before the session. If a tool is missing, restore existing dependencies with `npm ci` or `npm install`; never add libraries or edit `package.json`.
- Run `npm run format`, then `npm run check:code-quality` before writing the handoff. The quality gate prints the canonical class to use for each arbitrary value.
- Write `.workflow/handoff.json` with status, files changed, verification commands, deviations and missing spec items before optional cleanup. Reserve enough steps for the handoff, and write it immediately if you are close to the step limit.
- If blocked, set `status: "blocked"` and explain; do not guess.
