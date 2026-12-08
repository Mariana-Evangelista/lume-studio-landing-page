# websites-template

Production website built with Astro, Tailwind CSS, and React islands.

## Stack

- Astro + TypeScript
- Tailwind CSS v4 with design tokens
- React for interactive islands
- Playwright for end-to-end and visual regression tests

## Requirements

- Node.js 22.23.4 or later
- npm

## Getting started

```bash
npm install
npm run dev
```

## Structure

```text
src/components
src/layouts
src/pages
src/static-data
src/config
src/styles
src/sanity
src/images
src/assets
public
tests/project
tests/utils
scripts/generate-icons.ts
scripts/check-brand-assets.ts
scripts/deploy
.github
astro.config.mjs
playwright.config.ts
eslint.config.mjs
.prettierignore
.env.example
.gitignore
.nvmrc
README.md
AGENTS.md
src/scripts
```

## Copy and configuration

- Site metadata lives in `src/config`.
- Visible copy lives in `src/static-data`.
- The site is single-locale; there is no `src/i18n` folder.
- Sanity is an editorial overlay for allowlisted copy and images. Public pages read `src/static-data`, `src/assets/sanity/defaults` and the committed overrides manifest; the public build never calls Sanity.

## Sanity Studio and preview

- `/admin` mounts the embedded Studio. `/preview` renders the Studio perspective: drafts shows unpublished edits and published shows the last published documents.
- `/preview` and `/admin` are private: `noindex`, `no-store`, never linked from public pages and never listed in `sitemap.xml`.
- Only the preview route resolves drafts. Public pages stay static and never read Sanity at runtime.
- Environment: `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET`, `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, `SANITY_PREVIEW_SECRET` and optional `SANITY_STUDIO_URL`. Development and production never share a dataset.

## Publishing and promotion

- `integrations.sanity.publish` selects manual or auto publishing. Manual promotes the approved copy in a pull request. Auto runs the webhook, relay, promotion, tests, build, preview smoke, bot commit and production promotion without a pull request.
- Promote approved content with `npm run sanity:content:pull`; it runs copy and media in one transaction and rolls back on failure.
- Check drift with `npm run sanity:content:check`. Promote only copy with `npm run sanity:copy:pull` or only media with `npm run sanity:media`.
- `npm run sanity:publish:test` runs the development pipeline without commit or deploy. On localhost the Publish action publishes the document and calls the local relay.
- `npm run sanity:deploy:status` writes the status document shown in the Studio.
- `DEPLOY_ENABLED` is `false` by default and the deploy workflow never runs on push. Set the repository variable and run **Actions -> deploy -> Run workflow**, or publish in the Studio when auto mode is enabled.
- Roll back by promoting the last known good deployment in the Vercel dashboard or with `vercel rollback`, then run the deploy workflow again.

## Media and alt

- `src/assets/sanity/defaults` is the committed seed, `src/assets/sanity/overrides` holds published media, and `src/images/sanity-manifest.json` is the committed manifest. The public build downloads nothing.
- `npm run sanity:media` promotes published images, alt and enabled video. `npm run sanity:media:check` validates the manifest and files offline and runs in CI.
- `npm run sanity:seed` fills empty development fields, `npm run sanity:seed:reset` replaces the development baseline, and `npm run sanity:seed:production` / `npm run sanity:seed:production:reset` do the same for production.
- Content image slots require alt text (1-160 characters, no HTML); decorative slots require an empty alt. Replacing or adding an image requires a new alt.
- `npm run sanity:assets:orphans` and `npm run sanity:assets:prune` are manual storage maintenance commands and never run in a build or deploy.

## Production setup

- GitHub secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` and, with Vercel Deployment Protection, `VERCEL_AUTOMATION_BYPASS_SECRET`.
- The deploy workflow exports `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` so `vercel pull` can link the project without a committed `.vercel/project.json`. Copy both values from the Vercel project settings or from the local `.vercel/project.json` created by `vercel link`. The workflow fails before building when either value is missing.
- Vercel Deployment Protection: enable **Protection Bypass for Automation** in the Vercel project and store the generated secret as `VERCEL_AUTOMATION_BYPASS_SECRET`. The preview and production smoke steps send `x-vercel-protection-bypass` only when the secret exists, so the same workflow works with protection disabled.
- GitHub variable: `DEPLOY_ENABLED=false` until every secret exists. The deploy workflow runs only from manual dispatch or, with auto publishing, from the Sanity webhook.
- Vercel environment: the production variables the deployed site reads at build time.
- Manual steps: create the Vercel project and domain, configure DNS, HTTPS and the `www` redirect, add every secret, then set `DEPLOY_ENABLED=true`.
- GitHub secrets for Sanity: `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN` and, with auto publish, `DEPLOY_BOT_TOKEN`.
- Vercel environment for Sanity: `SANITY_ENV=production`, `SANITY_PROJECT_ID`, `PUBLIC_SANITY_PROJECT_ID`, `SANITY_DATASET`, `PUBLIC_SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, `SANITY_PREVIEW_SECRET` and, with auto publish, `SANITY_PUBLISH_SECRET`, `GITHUB_DISPATCH_TOKEN` and `GITHUB_REPOSITORY`.
- Sanity manual steps: create the production dataset, run `npm run sanity:seed:production`, add the production domain to the CORS origins, point the publish webhook at `/api/sanity/publish` with `SANITY_PUBLISH_SECRET` and invite the Studio members.

## Validation

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run test:e2e`
- `npm run check:brand-assets`
- `npm run format:check`
- `npm run sanity:content:check`
- `npm run sanity:media:check`

## Quality

- Product code is rewritten from the design manifest, never transcribed from source design files.
- No comments in product code; identifiers are English and semantic.
- No `px` and no arbitrary `px` Tailwind values. Use relative units or canonical utilities.
- Replace arbitrary values that match a canonical utility: `w-[32rem]` -> `w-lg`, `max-w-[32rem]` -> `max-w-lg`, `p-[2rem]` -> `p-8`, `text-[0.875rem]` -> `text-sm`, `rounded-[0.5rem]` -> `rounded-lg`.
- `src/styles/global.css` is the only product CSS file and owns the Tailwind preflight import and `@theme` tokens.
- Prettier formats product code and tests and sorts Tailwind classes.
- Static Astro by default; hydrate only interactive React islands.


## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Astro development server. |
| `npm run build` | Build the production output. |
| `npm run preview` | Preview the production build. |
| `npm run astro` |  |
| `npm run lint` | Run ESLint. |
| `npm run lint:fix` | Run ESLint with autofix. |
| `npm run format` | Format product code, tests and docs with Prettier. |
| `npm run format:check` | Verify Prettier formatting. |
| `npm run typecheck` | Run Astro and TypeScript checks. |
| `npm run test:e2e` | Run Playwright end-to-end and visual tests. |
| `npm run test:e2e:desktop` | Run Playwright on the desktop viewport. |
| `npm run test:e2e:laptop` | Run Playwright on the laptop viewport. |
| `npm run test:e2e:tablet` | Run Playwright on the tablet viewport. |
| `npm run test:e2e:mobile` | Run Playwright on the mobile viewport. |
| `npm run test:e2e:visual` | Run only the @visual snapshots. |
| `npm run test:e2e:visual:update` | Update the @visual snapshots intentionally. |
| `npm run generate:icons` | Compose the app icons from public/favicon.svg. |
| `npm run check:brand-assets` | Verify the provided brand assets and composed icons. |
| `npm run sanity:seed` | Fill empty copy and media fields from the code baseline. |
| `npm run sanity:seed:reset` | Replace the development Sanity baseline. |
| `npm run sanity:seed:production` | Fill the production Sanity dataset. |
| `npm run sanity:seed:production:reset` | Replace the production Sanity dataset. |
| `npm run sanity:media` | Promote published images, alt and enabled video into committed assets. |
| `npm run sanity:media:check` | Validate the committed media manifest and files offline. |
| `npm run sanity:copy:pull` | Promote approved Sanity copy into src/static-data. |
| `npm run sanity:copy:check` | Report drift between the published copy and the code. |
| `npm run sanity:content:pull` | Promote copy, images and alt in one transaction. |
| `npm run sanity:content:check` | Report copy drift and validate committed media. |
| `npm run sanity:baseline:check` | Compare the published Sanity baseline with the code copy without failing. |
| `npm run sanity:publish:test` | Run the development publish pipeline on published content without commit or deploy. |
| `npm run sanity:deploy:status` | Write the deployment status document for the publish pipeline. |
| `npm run sanity:assets:orphans` | List Sanity assets unreferenced by the document. |
| `npm run sanity:assets:prune` | Remove listed Sanity assets after the grace period. |

## Deployment

- Deployment values live in `src/config`.
- `deployment.adapter` identifies the host; it selects the Astro adapter and
  the native header configuration. Never hardcode a host in product code.
- Serve `dist/` with `public/_headers` for security and cache policy.
- `/preview` and `/admin` are private: noindex, no-store, and never linked
  from production pages.
- DNS, host, HTTPS, and the `www` redirect are configured on the host.
