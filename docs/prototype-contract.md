# Prototype contract

The prototype is the design contract for a website build. It is a runnable HTML/CSS/JS package, not an image.

## Package layout

```text
prototype/
|-- index.html          # home entry; extra pages use their own file
|-- about.html          # extra page example; nested pages use paths such as pt-br/index.html
|-- styles.css          # optional shared stylesheet
|-- app.js              # optional shared behavior script
|-- assets/             # optional images, fonts and other static files
|-- screenshots/        # fullPage desktop/laptop/tablet/mobile PNGs
|-- copy.json           # the only copy source
`-- design-report.json  # optional summary of the final design
```

The prototype root is served as a static site, so `index.html` and every page file sit at the root with their relative `styles.css`, `app.js` and `assets/` references.

`index.html`, `copy.json` and `screenshots/` are required. `styles.css`, `app.js` and `assets/` are optional: when present they must be a file, a file and a directory respectively; when absent the package still validates with a warning.

Fonts are evidence. Declare local binaries with `@font-face` in `styles.css` (or another CSS file) and keep the files under `assets/` or a `fonts/` folder. Every local `@font-face` source must exist, and every font binary must be declared; otherwise `page-spec:generate` fails before writing. Remote families declared through `fonts.googleapis.com` links are downloaded and verified, then rewritten to local `public/fonts/...` paths so builds do not depend on the remote stylesheet.

`design-report.json` is optional context. It is not a contract and it does not replace `copy.json`. If present, `qualityGateResult: "fail"` blocks the build; a missing report is a warning.

The full design dossier lives outside the worktree in `.mastra/runs/<runId>.json`. The workflow does not depend on it.

## Builder access

The builder may read the raw prototype as evidence for structure, spacing, grid, responsive behavior and assets. Read only the relevant `[data-section]` slice and the styles that apply to it. The delivered implementation must be rewritten as Astro components with Tailwind utilities and TypeScript interactions; never import or serve prototype CSS/JavaScript, and never reference `/prototype/...` at runtime. Visible copy comes only from `src/static-data`, and asset files must be copied into product asset directories.

`npm run assets:sync` converts prototype raster images to WebP (quality 82) under `src/assets/<section>/` or `src/assets/shared/`, copies SVG vectors and MP4 video unchanged, and never overwrites an existing file. The builder imports the synced local files with `astro:assets`; the prototype originals stay in `prototype/assets` as evidence.

## Copy format

`copy.json` supports two shapes. The workflow chooses the shape by checking whether any top-level key matches a `project.locales` value.

Shared copy (single-locale default, still accepted for every project):

```json
{
  "hero": { "headline": "Build faster with ACME" },
  "about": { "title": "About ACME" }
}
```

Per-locale copy (recommended for multi-locale projects):

```json
{
  "en": {
    "hero": { "headline": "Build faster with ACME" },
    "about": { "title": "About ACME" }
  },
  "pt-br": {
    "hero": { "headline": "Construa mais rapido com a ACME" },
    "about": { "title": "Sobre a ACME" }
  }
}
```

Rules:

- If at least one top-level key matches a project locale, the file is per-locale.
- Every project locale must have an object. A missing locale fails with `copy_locale_missing` at `copy.json.<locale>`; a non-object locale fails with `copy_locale_invalid`.
- Non-locale top-level keys are ignored in per-locale mode and produce a warning.
- If no top-level locale key exists, the same copy is written to every locale. Multi-locale projects get a warning because localized copy is expected.
- `src/static-data/site-content.ts` always receives the default locale copy; `src/static-data/<locale>/site-content.ts` receives that locale's copy.

## Required markup

Each section root uses `data-section="<section-id>"`. Copy nodes use `data-copy="<copy-key>"`. Interactive controls may use:

```html
<button
  data-testid="menu-button"
  data-behavior='{"trigger":"click","target":"[data-testid='menu-button']","action":"Open the mobile menu","expectedResult":"The menu becomes visible","accessibilityAssertion":"The button has aria-expanded='true'"}'
>
```

`data-behavior` is optional. The extractor falls back to a click interaction on the element.

The design manifest also records the CTA inventory for each section: every anchor or button whose class or `data-booking-request` marker identifies a booking/CTA control. The builder must render only those CTAs, with the prototype label and `data-cta` on the CtaLink output. `npm run check:cta` fails on an extra or missing CTA; a destination difference is only a warning because the Studio may change it later.

`copy.json` `texts` arrays are extraction evidence for layout and manifest checks. They must never define visible headings, names, plan titles or other content; those belong in explicit copy fields and Studio fields. Only CTA labels and internal navigation links remain fixed in code.

Every section id declared in `page-spec.json` must appear on a prototype section root. `generateDesignManifests` validates the markup before it launches a browser and fails with `section_markup_missing` (no annotated root) or `section_markup_incomplete` (listing the missing ids), so fix the prototype instead of retrying the step.

## Viewports

The extractor uses `design-report.json` or the HTML when they declare viewports. Otherwise it uses:

| Name    | Width | Height |
| ------- | ----: | -----: |
| desktop |  1440 |   1024 |
| laptop  |  1280 |    800 |
| tablet  |   768 |   1024 |
| mobile  |   375 |    812 |

Screenshots are named `<page-id>--<viewport>.png`; section screenshots are `<page-id>--<viewport>--<section-id>.png`.

## Multi-page manifests

Every page in `content.pages` with a `source` gets its own manifest. `source` is relative to the prototype root, so `"source": "about.html"` reads `prototype/about.html` and `"source": "pt-br/index.html"` reads `prototype/pt-br/index.html`. A spec without `content.pages` is treated as one `index` page that uses `designReference.entry`.

```text
.workflow/
|-- design-manifests/
|   |-- index.json
|   `-- about.json
`-- prototype-screenshots/
    |-- index/
    |   |-- index--desktop.png
    |   `-- index--desktop--hero.png
    `-- about/
        |-- about--desktop.png
        `-- about--desktop--about.png
```

The workflow verifies the prototype package once, then generates one manifest per page. The full `design-manifests/` directory and `prototype-screenshots/` tree are copied into each task worktree, and the task brief points at `.workflow/design-manifests/<page-id>.json`. The legacy `.workflow/design-manifest.json` is not written or read.

## Commands

- `npm run design:verify` validates the package. `--strict` requires screenshots. Pass `--locales en,pt-br --default-locale en` to validate per-locale copy.
- `npm run design:manifest` writes one manifest for the entry it is given (default `.workflow/design-manifests/index.json`).
- `npm run design:capture` writes fullPage and section screenshots.

## Guarantees

- `copy.json` is parsed with `CopyFileSchema` and must be a non-empty object.
- Per-locale copy is validated when project locales are supplied.
- `design-report.json` is parsed with `DesignReportSchema` when present.
- The manifest is validated with `DesignManifestSchema` before it is written.
- `prototypeHash` is a sha256 of the package files, ignoring screenshots, `.git` and `node_modules`.
