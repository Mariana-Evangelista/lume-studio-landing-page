---
name: prototype-to-astro
description: Convert the deterministic prototype manifest into Astro sections, Tailwind tokens and behavior scripts without inventing copy.
metadata:
  version: 1
---

# Prototype to Astro

Use the manifest named in `.workflow/task.json` (`designManifestPath`) as the contract. Multi-page builds write `.workflow/design-manifests/<pageId>.json`; single-page builds also keep `.workflow/design-manifest.json`. Do not inspect the prototype with vision.

## Inputs

- The task's design manifest: sections, selectors, bounding boxes, computed tokens, ARIA, animations, interactions, screenshots, copy keys.
- `.workflow/copy.json`: the copy source, keyed by section.
- `src/static-data`: materialized copy. Never import `page-spec`.

## Mapping

1. One Astro section component per manifest section, under `src/components/<pageId?>/<sectionId>/index.astro`.
2. Root element gets `id="<sectionId>"` and the same landmark/aria role as the manifest.
3. Map computed tokens to Tailwind theme tokens in `src/styles/theme.css`: colors, fonts, radii, spacing, shadows.
4. Use Tailwind utilities and relative units. No arbitrary pixel scales.
5. Recreate animations from the manifest with CSS or a small script; respect `prefers-reduced-motion`.
6. Implement interactions from the manifest with semantic elements and accessible state (`aria-expanded`, `hidden`, focus management).
7. Copy comes from `src/static-data` through props. Never hardcode visible text in the component.
8. Add a Playwright behavior test for each interaction and a visual snapshot at desktop, laptop, tablet and mobile.

## Guardrails

- Do not edit `prototype/**`, `page-spec*`, configs, engine or workflow scripts.
- Do not change UI to satisfy a test. Fix the implementation or the test expectation.
- If a manifest section, token or copy key is missing, stop and report it in the handoff.
