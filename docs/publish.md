# Publish

`integrations.sanity.publish` controls editorial publishing.

## Modes

- `manual`: promotion and commit happen in a content PR. The deploy workflow runs on manual dispatch and runs `sanity:media:check`; no relay or bot.
- `auto`: a Sanity publish triggers the webhook, relay, promotion, tests, build, preview smoke, bot commit and `vercel promote`; no PR.

`publish.dev.mode: "test"` is the development default. It runs the same promotion and tests without commit or deploy.

## Development flow

1. Open `/admin` on localhost.
2. Edit the section documents.
3. Click **Publish**. On localhost the built-in publish action is replaced by the development publish action.
4. The action publishes the document in the development dataset and posts to `/api/sanity/publish`.
5. The relay writes `deploymentStatus: queued`, starts `npm run sanity:publish:test` and returns `202`.
6. The runner updates the same document before and after each step:
   - content promotion (published content)
   - media check
   - typecheck
   - build
   - behavior e2e
7. The Studio polls the status document and shows the current step, progress and colors while the dialog is open.
8. The run ends as `tested` or `failed`; nothing is committed or deployed.
9. A second publish while a fresh run is pending is rejected with `409` and a clear message. Pending runs older than 15 minutes are treated as stale.

Content Releases, scheduled drafts and scheduled publishing are disabled by default (`integrations.sanity.releases: false`), so the document menu only offers the normal publish. Projects whose plan supports releases can enable them in the PageSpec.

The development runner never reuses the Studio dev server for e2e. It starts the production preview on `PLAYWRIGHT_PREVIEW_PORT` (default `4322`) with `CI=1`, so the Astro dev toolbar cannot leak into the tests.

## Production flow

1. An editor publishes a section.
2. The Sanity webhook calls `/api/sanity/publish` with `SANITY_PUBLISH_SECRET`.
3. The relay writes `deploymentStatus: queued` and dispatches `sanity-publish`.
4. GitHub Actions updates the status through content, media, build, preview, smoke, promote and production smoke.
5. GitHub Actions promotes, validates, builds once, previews, smokes, commits the promoted files with `DEPLOY_BOT_TOKEN`, and promotes to production.
6. The Studio reads `deploymentStatus`; failures show a friendly reason, technical detail and run URL.

`DEPLOY_ENABLED=false` blocks production until the repository variable and secrets are configured. The deploy workflow never runs on push, and a publish received while the switch is off writes `deploymentStatus: disabled`.

## Status document

`deploymentStatus` records:

- `environment`, `status`, `mode`;
- `step`, `progress`, `steps[]`;
- `documentRev`, `requestedRev`, `deployedRev`, `deploymentId`, `readyState`;
- `requestedAt`, `updatedAt`, `finishedAt`;
- `deployUrl`, `runUrl`;
- `failureReason`, `failureCode`, `failureDetail`.

Each step has `id`, `label`, `status`, `startedAt`, `finishedAt` and `message`.

The Studio summary uses Sanity UI tones and icons:

- queued / disabled: caution;
- testing / building / deploying: primary;
- tested / deployed: positive;
- failed: critical.

## Process execution

Never spawn `.cmd` files directly. On Windows, prefer:

```text
process.execPath + process.env.npm_execpath + npm arguments
```

Use `npm exec --yes -- playwright ...` instead of `npx playwright ...`. Fall back to `npm` with `shell: true` only when `npm_execpath` is unavailable.

All repository artifacts are in English.
