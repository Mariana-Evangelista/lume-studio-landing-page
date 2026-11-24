# Prototype contract

The prototype is the design contract for a website build. It is a runnable HTML/CSS/JS package, not an image.

## Package layout

```text
prototype/
|-- artefacts/          # HTML/CSS/JS + assets; served as a static site
|-- screenshots/        # fullPage desktop/laptop/tablet/mobile PNGs
|-- copy.json           # the only copy source
`-- design-report.json  # optional summary of the final design
```

`design-report.json` is optional context. It is not a contract and it does not replace `copy.json`. If present, `qualityGateResult: "fail"` blocks the build; a missing report is a warning.

The full design dossier lives outside the worktree in `.mastra/runs/<runId>.json`. The workflow does not depend on it.

## Required markup

Each section root uses `data-section="<section-id>"`. Copy nodes use `data-copy="<copy-key>"`. Interactive controls may use:

```html
<button
  data-testid="menu-button"
  data-behavior='{"trigger":"click","target":"[data-testid='menu-button']","action":"Open the mobile menu","expectedResult":"The menu becomes visible","accessibilityAssertion":"The button has aria-expanded='true'"}'
>
```

`data-behavior` is optional. The extractor falls back to a click interaction on the element.

## Viewports

The extractor uses `design-report.json` or the HTML when they declare viewports. Otherwise it uses:

| Name | Width | Height |
|---|---:|---:|
| desktop | 1440 | 1024 |
| laptop | 1280 | 800 |
| tablet | 768 | 1024 |
| mobile | 375 | 812 |

Screenshots are named `<page-id>--<viewport>.png`; section screenshots are `<page-id>--<viewport>--<section-id>.png`.

## Commands

- `npm run design:verify` validates the package. `--strict` requires screenshots.
- `npm run design:manifest` writes `.workflow/design-manifest.json`.
- `npm run design:capture` writes fullPage and section screenshots.

## Guarantees

- `copy.json` is parsed with `CopyFileSchema` and must be a non-empty object.
- `design-report.json` is parsed with `DesignReportSchema` when present.
- The manifest is validated with `DesignManifestSchema` before it is written.
- `prototypeHash` is a sha256 of the package files, ignoring screenshots, `.git` and `node_modules`.
