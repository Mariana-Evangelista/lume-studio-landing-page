# Tasks for add-acme-saas-landing

## T1 — Theme foundation: brand tokens and typography

Configure the Tailwind theme with the PageSpec brand tokens (brand-primary #2563eb, surface #ffffff, Inter sans font) and load Inter as the base font family. Set up the global stylesheet and base page shell only, with no section content.

**Files:** tailwind.config.mjs, src/styles/global.css, src/layouts/BaseLayout.astro

**Acceptance:**
- Tailwind exposes brand-primary (#2563eb) and surface (#ffffff) color utilities.
- Body text renders in Inter with a sans-serif fallback.
- Global stylesheet is imported once by BaseLayout and builds without warnings.
- No hero, form, or SEO markup is included in this task.

## T2 — Hero section copy, layout, and image

Build the hero vertical slice from the PageSpec hero section: headline 'Build faster', subheadline placeholder copy, and the hero-image asset (assets/images/hero.png) with alt text 'Product dashboard'. Implement responsive layout using Tailwind only.

**Files:** src/components/sections/Hero.astro, src/pages/index.astro

**Acceptance:**
- Hero renders on the / route with the exact headline 'Build faster'.
- Hero image uses assets/images/hero.png with alt 'Product dashboard'.
- Layout stacks on mobile and is side-by-side at desktop widths (>=1024px).
- Only Tailwind classes are used; no style tags or inline styles.
- Interfaces icons, if any, come from react-icons.

## T3 — Mobile menu toggle behavior with accessibility state

Add a responsive header with a menu button (data-testid='menu-button') that opens the mobile menu on click and exposes aria-expanded correctly. Use a React island only for the interactive toggle; header markup stays lightweight.

**Files:** src/components/Header.tsx, src/components/sections/Hero.astro, src/pages/index.astro

**Acceptance:**
- Clicking [data-testid='menu-button'] makes the mobile menu visible.
- Button has aria-expanded='false' initially and 'true' when the menu is open.
- Menu closes on second click and button state returns to aria-expanded='false'.
- Menu button is hidden at desktop widths and visible on mobile.
- Keyboard activation (Enter/Space) triggers the same behavior.

## T4 — SEO metadata and structured data

Add document-level SEO from the PageSpec: title 'ACME — Build faster', description, robots 'index,follow', and lang='en'. Include structured data placeholder handling that renders nothing when the array is empty.

**Files:** src/layouts/BaseLayout.astro, src/pages/index.astro

**Acceptance:**
- Rendered page has <title>ACME — Build faster</title>.
- Meta description matches the PageSpec description exactly.
- Meta robots is 'index,follow' and html lang is 'en'.
- No JSON-LD script is emitted when structuredData is empty.
- SEO changes are isolated from theme, hero, and menu code.

## T5 — Build and route acceptance verification

Verify the finished page against the PageSpec acceptance criteria: route / builds, required selectors resolve, and visual output stays within the 0.1 tolerance against tests/fixtures/reference.png at 1440x1200.

**Files:** package.json, tests/acceptance.spec.ts

**Acceptance:**
- npm run build completes without errors.
- Route / returns HTTP 200 in the preview server.
- Behavior assertion for open-mobile-menu passes.
- Visual comparison against tests/fixtures/reference.png is within 0.1 tolerance.
- No forbidden libraries (e.g. jquery) appear in dependencies.
