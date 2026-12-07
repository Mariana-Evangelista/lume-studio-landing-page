# Production

The production deploy is generated per project. Without `integrations.sanity`, only the simple pipeline exists. With Sanity, the pipeline follows `integrations.sanity.publish.mode`.

## Variants

| Variant       | Trigger                  | Deploy                                                           | Sanity publish            |
| ------------- | ------------------------ | ---------------------------------------------------------------- | ------------------------- |
| No Sanity     | manual dispatch          | preview + smoke + promote                                        | not available             |
| Sanity manual | manual dispatch          | preview + smoke + promote                                        | promotion in a content PR |
| Sanity auto   | Sanity publish, dispatch | promotion + tests + build + preview smoke + bot commit + promote | automatic, no PR          |

## Deploy switch

All variants are gated by the GitHub repository variable `DEPLOY_ENABLED`. It is `false` by default and the deploy workflow never triggers on push, so development pushes only run `ci.yml`. The deploy workflow runs from **Actions → deploy → Run workflow** or from the Sanity publish dispatch. While the switch is off, the deploy job is skipped, a Sanity publish dispatch writes `deploymentStatus: disabled` and no run fails.

## Environment

Development values live in `.env`. Deploy values are GitHub Actions/Vercel environment variables and secrets; the workflow never reads `.env`.

### GitHub Actions

Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DEPLOY_BOT_TOKEN`, `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, optional `VERCEL_AUTOMATION_BYPASS_SECRET`.

Variable: `DEPLOY_ENABLED=false`.

### Vercel

Environment: `SANITY_ENV=production`, `SANITY_PROJECT_ID`, `PUBLIC_SANITY_PROJECT_ID`, `SANITY_DATASET=production`, `PUBLIC_SANITY_DATASET=production`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, `SANITY_PREVIEW_SECRET`, `SANITY_PUBLISH_SECRET`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY`, optional `SANITY_STUDIO_URL`.

`GITHUB_DISPATCH_TOKEN` belongs to Vercel because the relay dispatches the workflow. `DEPLOY_BOT_TOKEN` belongs to GitHub Actions because the workflow commits.

## Pipeline

1. `ci.yml` runs lint, typecheck, build, unit, integration, e2e and `sanity:media:check` only for the production branch on push and pull request, plus manual dispatch. Test and development branches never trigger GitHub Actions.
2. `deploy.yml` runs only from manual dispatch or the Sanity publish dispatch and checks `DEPLOY_ENABLED`.
3. The promotion runs with `sanity:content:pull --force --strict`.
4. `sanity:media:check` validates defaults and overrides.
5. `npm run test:unit` and `npm run test:integration` run before the build.
6. `vercel build --prod` runs once.
7. The behavior e2e suite runs against the prebuilt output.
8. `vercel deploy --prebuilt` creates a preview.
9. The preview smoke runs; production is untouched.
10. Auto mode commits the promoted files with the bot and `[skip ci]`.
11. `vercel promote` promotes the deployment.
12. The production smoke runs.
13. `deploymentStatus` is written and shown in the Studio.

The publish pipeline does not run the pixel visual gate: client copy, media and alt change the page by design.

## Rollback

The workflow does not keep a previous deployment. To roll back, promote the last known good deployment from the Vercel dashboard or with `vercel rollback`, then run the deploy workflow again. A failed smoke or promote writes `deploymentStatus: failed` with the reason and run URL.

## Setup checklist

When the last task completes, `npm run engine:resume` and `npm run engine:finalize` print the production setup checklist for the project variant. Run `npm run production:setup` to print it again. The checklist lists GitHub secrets, GitHub variables, Vercel environment variables, manual steps and validation commands without printing values or deploying.

## Development

`npm run sanity:publish:test` promotes the published content in the development dataset and runs media check, typecheck, build and behavior e2e. It never commits or deploys. On localhost the built-in Publish action is replaced by the development publish action, which publishes the document and calls the local relay.
