# Publish

`integrations.sanity.publish` controls editorial publishing.

## Modes

- `manual`: promotion and commit happen in a content PR. The deploy workflow runs on manual dispatch and runs `sanity:media:check`; no relay or bot.
- `auto`: a Sanity publish triggers the webhook, relay, promotion, tests, build, preview smoke, bot commit and `vercel promote`; no PR.

`publish.dev.mode: "test"` is the development default. It runs the same promotion and tests without commit or deploy.

## Development flow

1. Open `/admin` on localhost.
2. Edit the `siteContent` document.
3. Run **Publish and test (dev)**.
4. The local relay writes `deploymentStatus: testing` in the development dataset.
5. `npm run sanity:publish:test` promotes, runs media check, typecheck, build and behavior e2e.
6. The status becomes `tested` or `failed`; nothing is committed or deployed.

## Production flow

1. An editor publishes `siteContent`.
2. The Sanity webhook calls `/api/sanity/publish` with `SANITY_PUBLISH_SECRET`.
3. The relay writes `deploymentStatus: queued` and dispatches `sanity-publish`.
4. GitHub Actions promotes, validates, builds once, previews, smokes, commits the promoted files with `DEPLOY_BOT_TOKEN`, and promotes to production.
5. The Studio reads `deploymentStatus`; failures show the reason and run URL.

`DEPLOY_ENABLED=false` blocks production until the repository variable and secrets are configured. The deploy workflow never runs on push, and a publish received while the switch is off writes `deploymentStatus: disabled`.

## Status document

`deploymentStatus` records environment, status, documentRev, requestedRev, deployedRev, deploymentId, readyState, requestedAt, finishedAt, deployUrl, runUrl and failureReason.

All repository artifacts are in English.
