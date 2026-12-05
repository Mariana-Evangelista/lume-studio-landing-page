# Sanity media overrides

Sanity can replace the raster images and, when enabled, the videos that ship with the code. The code assets remain the baseline: they are seeded into the dataset and used whenever an override is missing. SVG assets are brand and design code and never enter Sanity.

This document is the contract for the generated project and for the `sanity-integrator` agent.

## Folder contract

```text
src/assets/<section>/          source media (assets:sync)
src/assets/shared/             shared source media
src/assets/sanity/<section>/   generated overrides (gitignored, sanity:media)
src/images/registry.ts         overridable slots
src/images/sanity-manifest.json generated manifest
```

- Source folders are committed and never written by `sanity:media`.
- `src/assets/sanity/` is generated, gitignored and never written by `assets:sync`.
- Generated images are WebP; generated video is MP4 and only for enabled slots.
- Never store generated media in `public/media` or `public/sanity`.

## Formats

| Kind           | Source               | Generated               |
| -------------- | -------------------- | ----------------------- |
| Raster image   | WebP                 | WebP 1x and 2x          |
| Vector         | SVG, code-only       | never generated         |
| Video (opt-in) | MP4/H.264, max 50 MB | MP4 from the file asset |

`npm run assets:sync` converts prototype JPG/PNG to WebP (quality 82), copies SVG and MP4 unchanged and never overwrites an existing target. `npm run check:media` warns on legacy raster sources and fails when generated media breaks this contract. A legacy JPG/PNG that already has its WebP counterpart is an unused source: verify the WebP, then remove the legacy file.

## Registry

`src/images/registry.ts` is the single source for every overridable slot:

```ts
{ id, field, sourcePath, alt, width, height, kind: "image" | "video" }
```

- `id` is stable and never derived from a file name at runtime.
- `field` matches the Studio field exactly, for example `hero.poster`.
- `sourcePath` points under `src/assets/<section>/` or `src/assets/shared/`.
- SVG files never appear in the registry.
- Video slots appear only when `integrations.sanity.media.video` is `true`.

The Studio schema, the seed and `sanity:media` read the same registry. The Studio schema derives image fields with alt text; video fields exist only for enabled slots.

## Seed

| Command                                | Behavior                                                 |
| -------------------------------------- | -------------------------------------------------------- |
| `npm run sanity:seed`                  | Fill empty copy and media fields from the code baseline. |
| `npm run sanity:seed:reset`            | Replace the development baseline.                        |
| `npm run sanity:seed:production`       | Fill the production dataset.                             |
| `npm run sanity:seed:production:reset` | Replace the production dataset.                          |

- The normal seed only fills empty fields; it never overwrites an editor change.
- The seed and `sanity:media` load `.env` explicitly through the shared server env loader because they run outside Astro, and they use the dataset selected by `SANITY_DATASET`/`PUBLIC_SANITY_DATASET`.
- Each empty image slot uploads the committed WebP source and stores the asset reference plus alt.
- SVG is never uploaded. Video uploads only when the PageSpec enables it, as MP4/H.264 up to 50 MB.
- After the Sanity task merges, the engine runs `sanity:seed` against the development dataset and then `sanity:media`; a seed failure is reported but does not fail the task.

## Build sync

`npm run sanity:media`:

1. Reads the published `siteContent` document.
2. Downloads each image slot as WebP 1x/2x into `src/assets/sanity/<section>/`.
3. Downloads enabled video slots into the same generated tree.
4. Writes `src/images/sanity-manifest.json`.
5. Removes generated files that are no longer in the manifest.

A failed download warns and omits the slot, so the component falls back to the code asset. The generated tree is discarded and rebuilt; it is never committed.

`prebuild` runs `sanity:media` when the integration exists so a local build matches production. `predev` runs it before the local dev server, so a published image change reaches the public dev pages on reload. The deploy workflow runs it after `vercel pull` and before `vercel build`. Media failures never block the deploy.

## Components

`SiteImage` resolves `manifest[slot]` first and falls back to the imported code asset. It renders explicit `width`, `height`, `srcset`, `loading` and `decoding`, and never imports Sanity or a CDN URL.

`SiteVideo` exists only when video overrides are enabled. It resolves the generated MP4 first and falls back to the code MP4; its poster is an image slot.

Section components use `SiteImage` for raster images and keep SVG imports direct. No component references `/prototype` or `cdn.sanity.io` on a public page.

## Security and SEO

- The public build keeps `img-src 'self' data:` and `media-src 'self'`.
- Only `/preview` may load `cdn.sanity.io` for drafts, and it stays `noindex` and `no-store`.
- Public robots come from `page-spec.seo.robots`; only `/admin` and `/preview` are always noindex. A project may be indexable even when Sanity is enabled.

## Maintenance

| Command                         | Behavior                                                           |
| ------------------------------- | ------------------------------------------------------------------ |
| `npm run sanity:assets:orphans` | List image assets unreferenced by the published document or drafts |
| `npm run sanity:assets:prune`   | Remove the listed assets after the grace period                    |

Both are manual. They never run in a build, a deploy or the Studio publish flow. The grace period protects fresh uploads, and drafts are considered so a deleted published asset is not removed while an editor still uses it.

## Validation

```bash
npm run check:media
npm run check:pipeline
npm run check:security
npm run build
```

`check:media` validates the folder and format contract. `check:pipeline` requires `sanity:media` in the deploy workflow and in `package.json`. `check:security` keeps the public CSP strict and the private routes noindex.
