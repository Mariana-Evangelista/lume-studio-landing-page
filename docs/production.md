# Production

The production deploy is generated per project. Without `integrations.sanity`, only the simple pipeline exists. With Sanity, the pipeline follows `integrations.sanity.publish.mode`.

## Variants

| Variant       | Trigger                              | Deploy                                                           | Sanity publish            |
| ------------- | ------------------------------------ | ---------------------------------------------------------------- | ------------------------- |
| No Sanity     | push, manual                         | preview + smoke + promote                                        | not available             |
| Sanity manual | push, PR, manual                     | preview + smoke + promote                                        | promotion in a content PR |
| Sanity auto   | Sanity publish webhook, push, manual | promotion + tests + build + preview smoke + bot commit + promote | automatic, no PR          |

## Deploy switch

All variants are gated by the GitHub repository variable `DEPLOY_ENABLED`. It is `false` by default. The deploy job fails with a clear message until the variable is `true` and the secrets are configured.

## Environment

Development values live in `.env`. Deploy values are GitHub Actions/Vercel environment variables and secrets; the workflow never reads `.env`.

### GitHub Actions

Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DEPLOY_BOT_TOKEN`, `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, optional `VERCEL_AUTOMATION_BYPASS_SECRET`.

Variable: `DEPLOY_ENABLED=false`.

### Vercel

Environment: `SANITY_ENV=production`, `SANITY_PROJECT_ID`, `PUBLIC_SANITY_PROJECT_ID`, `SANITY_DATASET=production`, `PUBLIC_SANITY_DATASET=production`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, `SANITY_PREVIEW_SECRET`, `SANITY_PUBLISH_SECRET`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY`, optional `SANITY_STUDIO_URL`.

`GITHUB_DISPATCH_TOKEN` belongs to Vercel because the relay dispatches the workflow. `DEPLOY_BOT_TOKEN` belongs to GitHub Actions because the workflow commits.

## Pipeline

1. `ci.yml` runs lint, typecheck, build, unit, integration, e2e and `sanity:media:check`.
2. `deploy.yml` checks `DEPLOY_ENABLED`.
3. The promotion runs with `sanity:content:pull --force --strict`.
4. `sanity:media:check` validates defaults and overrides.
5. `vercel build --prod` runs once.
6. The behavior e2e suite runs against the prebuilt output.
7. `vercel deploy --prebuilt` creates a preview.
8. The preview smoke runs; production is untouched.
9. Auto mode commits the promoted files with the bot and `[skip ci]`.
10. `vercel promote` promotes the deployment.
11. The production smoke runs.
12. `deploymentStatus` is written and shown in the Studio.

The publish pipeline does not run the pixel visual gate: client copy, media and alt change the page by design.

## Rollback

The workflow captures the previous production deployment before promoting. A failed smoke or promote restores the previous deployment and writes `deploymentStatus: failed` with the reason and run URL.

## Development

`npm run sanity:publish:test` promotes in the development dataset and runs media check, typecheck, build and behavior e2e. It never commits or deploys. The Studio action **Publish and test (dev)** calls the local relay.
