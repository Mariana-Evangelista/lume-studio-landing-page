# Sanity media overrides

Sanity can replace the raster images and, when enabled, the videos that ship with the code. The public build never downloads media: the approved image, its alt and the manifest are promoted into the repository and served as static files. The code assets remain the baseline and the fallback. SVG assets are brand and design code and never enter Sanity.

This document is the contract for the generated project and for the `sanity-integrator` agent.

## Folder contract

```text
src/assets/<section>/             source media for projects without Sanity (assets:sync)
src/assets/shared/                shared source media; SVG and MP4 stay here with Sanity
src/assets/sanity/defaults/<page>/<section>/   committed raster defaults (assets:sync)
src/assets/sanity/overrides/<page>/<section>/  committed overrides (sanity:media)
src/assets/.sanity-staging/       temporary staging, gitignored
src/assets/.sanity-backup/        temporary rollback, gitignored
src/images/registry.ts            overridable slots
src/images/sanity-manifest.json   committed manifest
```

- Source folders are committed and never written by `sanity:media`.
- `src/assets/sanity/` is committed, managed and never written by `assets:sync`.
- `src/assets/sanity/` is replaced as a whole by the promotion; files not in the new manifest are deleted.
- The baseline in `src/assets/<section>/` and `src/assets/shared/` is never touched by the promotion.
- Never store managed media in `public/media` or `public/sanity`.

## Formats

| Kind           | Source               | Managed output               |
| -------------- | -------------------- | ---------------------------- |
| Raster image   | WebP                 | one WebP per slot, committed |
| Vector         | SVG, code-only       | never generated              |
| Video (opt-in) | MP4/H.264, max 50 MB | MP4 from the file asset      |

- `npm run assets:sync` converts prototype JPG/PNG to WebP (quality 82), copies SVG and MP4 unchanged and never overwrites an existing target.
- The promotion downloads a single WebP per image slot at the largest width needed (`min(displayWidth * 2, 3200)` or the native width). `astro:assets` generates the responsive `srcset` at build.
- Managed images are WebP and managed video is MP4. SVG is never uploaded or downloaded.
  - The PageSpec `media` registry must declare every raster: `editable: true` assets live under `src/assets/sanity/defaults`, appear in `src/images/registry.ts` and in the Studio; `editable: false` assets stay in `src/assets/<section>/`, are code assets and never appear in the registry or the Studio. `check:media` fails on a raster outside `src/assets/sanity` unless the PageSpec declares it `editable: false`.

- `npm run check:media` fails on undeclared raster files outside `src/assets/sanity/` when Sanity is enabled, warns on legacy raster sources without Sanity, and validates the managed folder against the manifest.

## Registry

`src/images/registry.ts` is the single source for every overridable slot:

```ts
{ id, field, sourcePath, alt, decorative?, displayWidth, displayHeight, kind: "image" | "video" }
```

- `id` is stable and never derived from a file name at runtime.
- `field` matches the Studio field exactly, for example `hero.poster`.
- `sourcePath` points under `src/assets/sanity/defaults/<page>/<section>/`; non-Sanity assets stay in `src/assets/<section>/` or `src/assets/shared/`.
- `alt` is the baseline alt. `decorative` slots require an empty alt.
- SVG files never appear in the registry.
- Video slots appear only when `integrations.sanity.media.video` is `true`.
- The registry is data-only: it must not import Node or server-only modules.

The Studio schema, the seed, the promotion and the check read the same registry. The Studio schema derives image fields with editable alt text; video fields exist only for enabled slots.

## Alt

- Content slots require a non-empty alt (1 to 160 characters, no HTML).
- Decorative slots require `alt: ""` and render `alt=""` plus `aria-hidden`.
- The Studio starts with the registry alt and validates the field.
- Replacing or adding an image in a content slot requires a new alt. The promotion fails when the asset reference changed and the alt is empty or identical to the previous manifest alt; `--allow-same-alt` is an explicit override.
- An alt-only change updates the manifest without downloading the image again.
- `sanity:media:check` validates the manifest alt; the public HTML uses the manifest alt, and the preview uses the draft alt.

## Seed

| Command                                | Behavior                                                 |
| -------------------------------------- | -------------------------------------------------------- |
| `npm run sanity:seed`                  | Fill empty copy and media fields from the code baseline. |
| `npm run sanity:seed:reset`            | Replace the development baseline.                        |
| `npm run sanity:seed:production`       | Fill the production dataset.                             |
| `npm run sanity:seed:production:reset` | Replace the production dataset.                          |

- The normal seed only fills empty fields; it never overwrites an editor change.
- The seed fills an image slot only when the slot has no asset. If an asset exists, it does not touch the image or the alt, even when the alt is empty.
- The seed and the CLI load `.env` explicitly through the shared server env loader because they run outside Astro, and they use the dataset selected by `SANITY_DATASET`/`PUBLIC_SANITY_DATASET`.
- Each empty image slot uploads the committed default WebP and stores the asset reference plus alt.
- SVG is never uploaded. Video uploads only when the PageSpec enables it, as MP4/H.264 up to 50 MB.
- After the Sanity task merges, the engine runs `sanity:seed` against the development dataset. It does not run `sanity:media`: media promotion is an editorial action and must not dirty the committed tree.

## Promotion

`npm run sanity:media`:

1. Reads the published `siteContent` document.
2. Resolves the registry slots.
3. Reuses the current file when the asset reference and revision did not change; otherwise downloads the source as WebP into `src/assets/.sanity-staging/`.
4. Downloads enabled video slots into the same staging tree.
5. Validates content type, dimensions, size and alt.
6. Computes the new manifest in memory.
7. Fails when an image changed and the alt is empty or identical to the previous manifest alt, unless `--allow-same-alt` is passed.
8. Replaces `src/assets/sanity/overrides/` with the staging tree through backup, rename and rollback; defaults are not touched.
9. Writes `src/images/sanity-manifest.json` last, atomically.
10. Removes the backup, empty directories and any file outside the new manifest.

A failed download or validation aborts the promotion and keeps the previous folder and manifest. `--dry-run` prints the file and manifest diff without writing. Running the command twice without changes is idempotent and does not rewrite the manifest.

## Check

`npm run sanity:media:check` is offline and runs before the build in CI. It fails when:

- a manifest entry has no file;
- a managed file has no manifest entry;
- the manifest version is missing or unknown;
- the manifest references a slot that is not in the registry;
- the managed folder contains SVG, JPG or PNG;
- a staging or backup directory is left behind;
- video exists without `integrations.sanity.media.video`;
- the alt is empty for a content slot, longer than 160 characters or contains HTML;
- an empty directory remains.

## Components

`SiteImage` resolves `manifest.slots[slot]` first and falls back to the imported default from `src/assets/sanity/defaults/`. It uses the manifest alt, renders explicit `width`, `height`, `srcset`, `loading` and `decoding`, supports preview overrides and decorative slots, and never imports Sanity or a CDN URL.

`SiteVideo` exists only when video overrides are enabled. It resolves the committed MP4 first and falls back to the code MP4; its poster is an image slot.

Section components use `SiteImage` for raster images and keep SVG imports direct. No component references `/prototype` or `cdn.sanity.io` on a public page.

## Preview

Only `/preview` may load `cdn.sanity.io`. It resolves the draft image and the draft alt through a preview-only server resolver and passes them to `SiteImage` as typed overrides. Public pages keep `img-src 'self' data:` and `media-src 'self'`; the preview route sets its own CSP with the Sanity CDN.

## Security and SEO

- The public build keeps `img-src 'self' data:` and `media-src 'self'`.
- Only `/preview` may load `cdn.sanity.io` for drafts, and it stays `noindex` and `no-store`.
- Public robots come from `page-spec.seo.robots`; only `/admin` and `/preview` are always noindex. A project may be indexable even when Sanity is enabled.

## Maintenance

| Command                         | Behavior                                                           |
| ------------------------------- | ------------------------------------------------------------------ |
| `npm run sanity:assets:orphans` | List image assets unreferenced by the published document or drafts |
| `npm run sanity:assets:prune`   | Remove the listed assets after the grace period                    |

Both are manual. They never run in a build, a deploy or the Studio publish flow. They clean Sanity storage; they do not touch the committed managed folder.

## After eject

`sanity:media`, `sanity:media:check`, `sanity:seed` and the manifest are product code. The promotion is the only way to update managed media after the workflow is ejected. The public build stays offline and never calls Sanity.

## Validation

```bash
npm run check:media
npm run sanity:media:check
npm run check:pipeline
npm run check:security
npm run build
```

`check:media` validates defaults and overrides against the manifest. `sanity:media:check` is the offline product check the CI runs. `check:pipeline` keeps the deploy workflow on product scripts and never on `sanity:media`; the auto publish variant adds the relay, bot commit and status. `check:security` keeps the public CSP strict and the private routes noindex.
