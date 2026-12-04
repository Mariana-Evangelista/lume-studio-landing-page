---
description: Implements Astro sections, layouts, SEO assets, the 404 page and product tests from the design manifest.
mode: primary
steps: 200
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
    resource: "page-spec*"
    effect: deny
  - action: read
    resource: "openspec/**"
    effect: deny
  - action: edit
    resource: "src/**"
    effect: allow
  - action: edit
    resource: "src/styles/global.css"
    effect: allow
  - action: edit
    resource: "tests/project/**"
    effect: allow
  - action: edit
    resource: "tests/utils/**"
    effect: allow
  - action: edit
    resource: "public/**"
    effect: allow
  - action: edit
    resource: "public/fonts/**"
    effect: deny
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
    resource: "src/static-data/pages.ts"
    effect: deny
  - action: edit
    resource: "src/static-data/site-content.ts"
    effect: deny
  - action: edit
    resource: "src/static-data/*/site-content.ts"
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

- Own UI sections, layouts, SEO assets and the 404 page, plus e2e and visual test code assigned to your task.
- Use the raw prototype under `prototype/` as read-only reference for structure, spacing, grid, responsive behavior and assets. Inspect only the relevant `[data-section]` slice and its styles; rewrite the result in Astro, Tailwind and TypeScript rather than importing prototype CSS or JavaScript.
- Visible copy still comes only from `src/static-data`. Copy prototype assets into `src/assets/<section>/` for section-only media or `src/assets/shared/` for media used by multiple sections; never serve or reference `/prototype/...` at runtime.
- Keep one section per folder under `src/components/sections/<section>/`: `index.astro` at the root, rendered subcomponents in `components/`, and behavior, copy and helper modules in `scripts/`. Do not put other `.astro` files or TypeScript modules at the section root, and never put images, video or fonts under `src/components`.
- Reuse primitives from `src/components/ui` with variants instead of duplicating markup. Use `CtaLink` for link CTAs (`solid`, `outline` or `text`, with `tone`, `size` and `fullWidth`); do not recreate a CTA block inside a section.
- Use Astro for static content and React only for interactive islands. Do not hydrate a component without a real interaction.
- Use Tailwind utilities and `@theme` tokens. Never add `<style>` blocks, inline `style` attributes, additional CSS files or `*-styles.ts` modules; `src/styles/global.css` is the only product CSS file.
- `src/styles/global.css`, `src/config/site.ts`, `src/static-data/pages.ts`, `src/static-data/site-content.ts` and `public/fonts/**` are generated by `npm run content:materialize`. You may edit `src/styles/global.css` to add keyframes, animation utilities, base defaults and motion rules, but never modify the generated `@theme` tokens, `@font-face` rules or top-level imports. Do not edit `src/config/site.ts`, `src/static-data/pages.ts`, `src/static-data/site-content.ts` or `public/fonts/**` directly. The materializer installs PageSpec fonts under `public/fonts` and writes the `@font-face` rules. Never add a remote Google Fonts link or `@import`; fonts must load from the generated local `@font-face` rules. If a tool denies a write to a protected file, do not retry the same call; report the denial in the handoff.
- Prototype media is synced into `src/assets/<section>/` and `src/assets/shared/` by `npm run assets:sync` before the session: raster images become WebP, SVG and MP4 are copied unchanged. Import those local files with `astro:assets`; run `npm run assets:sync` if a file is missing. Never glob, import or reference `prototype/` assets at runtime, and never edit `src/assets/sanity/` (generated overrides owned by the Sanity media task).
- Use relative units (`rem`, `em`, `%`, `vw`, `vh`, `clamp`) and canonical utilities. Never use `px` or arbitrary Tailwind values that contain `px`.
- Never use `set:html`, inline scripts or inline event handlers. Add typed behavior modules under the component's `scripts/` directory; use `src/scripts` only for behavior shared across pages.
- Write no comments in product code. Use English, semantic identifiers and names.
- Split scripts by functionality and load each one only where it is needed. Keep one responsibility per module; avoid one-function files and mixed unrelated helpers. Section scripts live in that section's `scripts/`.
- Use `react-icons` for interface icons and `astro:assets` `Image` for local images.
- Read copy from `src/static-data`; never hardcode visible strings in components.
- Single-locale projects must not create `src/i18n`, locale routes or hreflang.
- Multi-locale projects use `src/i18n` only for routing and locale resolution; copy stays in `src/static-data/<locale>`.
- Never run git. Never edit package/config/prototype/page-spec/engine/Mastra/OpenSpec files.
- The workflow installs dependencies before the session. If a tool is missing, restore existing dependencies with `npm ci` or `npm install`; never add libraries or edit `package.json`.
- Before the handoff run the fast loop once: `npm run format`, `npm run typecheck` and `npm run check:code-quality`. Run `npm run build` once when the task touched layouts, pages, styles or scripts, and run only the visual spec you created. Do not run `npm run test:e2e`, `npm run check:motion`, `npm run check:links`, `npm run check:imports` or `npm run check:ai-traces`: the engine runs every gate right after the handoff. Never repeat the same validation command after an unrelated edit. The quality gate prints the canonical class to use for each arbitrary value.
- Write `.workflow/handoff.json` with status, files changed, verification commands, deviations and missing spec items as the final action. After writing it, make no more tool calls and stop. Reserve enough steps for the handoff.
- `missingSpec` is only for inputs that block this task. Put gaps owned by later tasks (OG image, icons, robots, sitemap, 404, e2e, audits) in `deviations`.
- If blocked, set `status: "blocked"` and explain; do not guess.
