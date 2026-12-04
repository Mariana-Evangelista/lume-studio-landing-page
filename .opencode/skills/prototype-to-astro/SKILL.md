---
name: prototype-to-astro
description: Convert the deterministic prototype manifest into rewritten Astro sections, Tailwind tokens and behavior scripts without copying prototype code.
metadata:
  version: 2
---

# Prototype to Astro

Use the manifest named in `.workflow/task.json` (`designManifestPath`) as the contract. Every build writes `.workflow/design-manifests/<pageId>.json`.

Read the raw prototype under `prototype/` as read-only reference. Inspect the relevant `[data-section]` slice and its CSS for structure, spacing, grid, responsive behavior and assets, then rewrite the result in Astro, Tailwind and TypeScript. Never import or serve prototype CSS/JavaScript, and never reference `/prototype/...` at runtime.

## Inputs

- The task's design manifest: sections, selectors, bounding boxes, computed tokens, ARIA, animations, interactions, screenshots, copy keys and visible texts per viewport.
- `.workflow/design-report.json`: the approved design direction and effective tokens.
- `.workflow/copy.json` and `src/static-data`: materialized copy. Never import `page-spec`.
- Repository source: components, layouts, config, i18n and existing scripts.

## Mapping

1. One Astro section per manifest section: `src/components/sections/<sectionId>/index.astro` for a landing page, or `src/components/<pageId>/<sectionId>/index.astro` for an institutional page. Keep only `index.astro` at that root; rendered subcomponents go in `components/`, and TypeScript modules go in `scripts/`.
2. Root element gets `id="<sectionId>"` and the same landmark/aria role as the manifest.
3. Map computed tokens to `@theme` tokens in `src/styles/global.css`: colors, fonts, radii, spacing, shadows. This is the only product CSS file.
4. Use canonical Tailwind utilities and relative units (`rem`, `em`, `%`, `vw`, `vh`, `clamp`). Never write `px` or arbitrary values that contain `px`. Replace arbitrary values that match a canonical utility: `w-[32rem]` -> `w-lg`, `max-w-[32rem]` -> `max-w-lg`, `p-[2rem]` -> `p-8`, `text-[0.875rem]` -> `text-sm`, `rounded-[0.5rem]` -> `rounded-lg`. Variants and negatives keep their prefix.
5. Recreate animations with utilities or a small typed script; respect `prefers-reduced-motion`.
6. Implement interactions with semantic elements, accessible state (`aria-expanded`, `hidden`, focus management) and a script module under the section's `scripts/` directory. Use `src/scripts` only for behavior shared across pages. Split each script by functionality and load it only where it is needed.
7. Copy comes from `src/static-data` through typed props. Never hardcode visible text in the component. Every text in the manifest `texts` and in `taskTexts` must appear in the built section for its viewport; do not drop a title or paragraph because the prototype screenshot crops it.
8. Put section media in `src/assets/<sectionId>/` and media used by multiple sections in `src/assets/shared/`; never keep images, video or fonts under `src/components`. Prototype media is synced there automatically by `npm run assets:sync`: raster images become WebP, SVG and MP4 stay unchanged. Import those local files with `astro:assets` and never glob or reference `prototype/` assets at runtime. Never edit `src/assets/sanity/`, which holds generated overrides.
9. Add a Playwright behavior test for each interaction and a visual snapshot at desktop, laptop, tablet and mobile.

## Product quality

- No comments in `src/components`, `src/layouts`, `src/pages`, `src/scripts`, `src/static-data`, `src/config`, `src/i18n`, `src/styles`, `tests/project` or `tests/utils`.
- Identifiers, variables and functions are English and semantic.
- No `<style>` tags, `style` attributes, extra CSS files, `*-styles.ts` modules, `set:html`, inline scripts or inline event handlers.
- Reuse primitives from `src/components/ui` with variants. Use `CtaLink` for link CTAs (`solid`, `outline` or `text`, with `tone`, `size` and `fullWidth`) instead of duplicating CTA markup.
- Static Astro output by default. React only for interactive islands; never hydrate a display-only component.
- Use `astro:assets` `Image` for local images and accessible landmarks.
- Prefer small cohesive modules over arbitrary line-count targets. Keep private helpers with their owner; split when there is a second reason to change, real reuse or distinct state. Avoid one-function files and mixed unrelated utilities.
- Run `npm run format` after large edits, then `npm run check:code-quality` before the handoff. The gate is blocking and prints copy-pasteable canonical suggestions. Use `npm run suggest:tailwind -- "w-[32rem] md:p-[2rem]"` for one-off class strings.
- `check:code-quality` excludes copy files (`src/static-data/site-content.ts` and localized equivalents) from text rules, but still checks `types.ts`, `pages.ts` and every other product module.
- Prettier formats code and sorts Tailwind classes; it does not replace `check:code-quality`, `typecheck` or tests.

## Guardrails

- `prototype/**` is read-only evidence; do not edit `page-spec*`, configs, engine or workflow scripts.
- Do not change UI to satisfy a test. Fix the implementation or the test expectation.
- If a manifest section, token or copy key is missing, stop and report it in the handoff.
