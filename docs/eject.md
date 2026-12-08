# Finalize and eject

Phase 9 turns a workflow-generated site into a plain Astro product. There are three entry points:

| Command                     | Purpose                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm run engine:finalize`   | Runs every product gate, freezes the final Astro baselines, and validates eject readiness. Never deletes workflow files. |
| `npm run check:eject-ready` | Scans product code and product configs for workflow dependencies.                                                        |
| `npm run engine:eject`      | Removes workflow tooling and rewrites product files. Supports `--dry-run` and requires `--confirm`.                      |

`engine:finalize` runs, in order:

1. `npm run lint`
2. `npm run typecheck`
3. `npm run build`
4. `npm run test:unit`
5. `npm run test:integration`
6. `npm run test:e2e:visual:update` (freezes the shipped snapshots)
7. `npm run test:e2e`
8. `npm run check:imports`
9. `npm run check:security`
10. `npm run check:media`
11. `npm run check:code-quality`
12. `npm run format:check`
13. `npm run check:eject-ready`

It then asserts that `page-spec.json`, `src/engine`, `src/mastra`, and `openspec` still exist. Useful flags: `--skip-gates`, `--no-baselines`, `--json`, `--root <path>`. The `engine:finalize:skip-gates` npm script is a shortcut for checking readiness without rerunning the gates.

## check:eject-ready

The gate scans:

- `src/**` except `src/engine` and `src/mastra`
- `tests/project/**` and `tests/utils/**`
- `astro.config.mjs`, `playwright.config.ts`, `eslint.config.mjs`, `sanity.config.*`
- product scripts in `package.json`

It fails when product code:

- imports `page-spec*`
- imports `src/engine`, `src/mastra`, `openspec`, `prototype`, `.workflow`, `data`, `worktrees`, `tests/engine`, or workflow scripts
- imports workflow packages (`@mastra/*`, `mastra`, `better-sqlite3`, `vitest`, `zod`, and the workflow-only list in `src/engine/eject/plan.ts`)
- references workflow engine tests from Playwright
- has a product script (`dev`, `build`, `test:e2e*`, `lint`, `format`, `format:check`, `typecheck`, `generate:icons`, `check:brand-assets`) that calls a workflow path

The gate intentionally ignores workflow scripts and dependencies at the repository root: they are expected before the eject and are rewritten by it.

## Engine:eject safety

```bash
npm run engine:eject:dry-run   # prints the exact plan, changes nothing
npm run engine:eject:confirm   # applies it
```

Equivalent direct invocations: `npx tsx scripts/eject.ts --dry-run` and
`npx tsx scripts/eject.ts --confirm`. `npm run engine:eject --dry-run` is also a
dry run: npm consumes the flag and the CLI reads `npm_config_dry_run`.

- `--dry-run` never writes, deletes, or rewrites anything.
- Real mode refuses to run without `--confirm`.
- Real mode refuses a dirty Git worktree unless `--allow-dirty` is passed. Commit or run on a disposable clone.
- Real mode runs `check:eject-ready` first and aborts on violations, so it cannot silently delete code the site still imports.
- `--root <path>` targets another checkout; `--json` prints a machine-readable plan.

Validate the destructive path on a disposable clone, never on the working branch:

```bash
git clone --branch workflow/v2 <repo-url> /tmp/eject-check
cd /tmp/eject-check
npm install
npm run engine:eject:dry-run
npm run engine:eject:confirm
npm install
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

## What is removed

| Path                                                                                  | Reason                                                                             |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `page-spec.json`, `page-spec.schema.json`                                             | PageSpec orchestration                                                             |
| `prototype/`                                                                          | Design contract, not runtime code                                                  |
| `src/engine/`, `src/mastra/`                                                          | Workflow engine and agents                                                         |
| `openspec/`                                                                           | Planning directory                                                                 |
| `.workflow/`, `data/`, `worktrees/`, `.mastra/`, `.agents/`                           | Run state, databases, worktrees, agent state                                       |
| `.astro/`, `dist/`, `playwright-report/`, `test-results/`                             | Generated output                                                                   |
| `scripts/design/`, `scripts/checks/`, `scripts/smokes/`, workflow scripts             | Workflow tooling                                                                   |
| `tests/engine/`, `tests/setup.ts`, `vitest.config.ts`, `vitest.integration.config.ts` | Engine unit/integration tests                                                      |
| `.opencode/`, `.vscode/`                                                              | Workflow agents, skills, and editor settings                                       |
| `AGENTS.md`, `opencode.json`                                                          | Local agent rules and OpenCode configuration; `AGENTS.md` is added to `.gitignore` |
| `.env.example`                                                                        | Environment documentation; deploy values live in GitHub Actions and Vercel         |
| `scripts/generate-icons.ts`, `scripts/check-brand-assets.ts`                          | Manual brand asset maintenance; generated assets stay committed                    |
| `docs/page-spec-generator.md`, `docs/prototype-contract.md`, `docs/eject.md`          | Workflow documentation; this file is removed too. `docs/` is removed when empty.   |

## What is rewritten

| File                                     | Change                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `package.json`                           | Keeps product scripts only (`dev`, `build`, `preview`, `lint`, `format`, `typecheck`, `test:e2e*`, `sanity:*`). Drops workflow scripts and packages (`@mastra/*`, `mastra`, `better-sqlite3`, `vitest`, `zod`, `cheerio`, `pixelmatch`, `pngjs`, `fast-glob`, `dotenv`, `esbuild`, matching types) and removes `docs` and `AGENTS.md` from the format globs. |
| `package-lock.json`                      | Prunes unreachable workflow entries by name; no network required. Run `npm install` afterwards to normalize it.                                                                                                                                                                                                                                              |
| `README.md`                              | Replaces the engine README with product stack, structure, scripts, and deployment notes.                                                                                                                                                                                                                                                                     |
| `.gitignore`                             | Removes workflow entries such as `.mastra/`, `data/`, `worktrees/`, `.agents/`, `.opencode/*`, `.vscode/`, and adds `AGENTS.md`.                                                                                                                                                                                                                             |
| `.prettierignore`                        | Keeps product ignore paths only.                                                                                                                                                                                                                                                                                                                             |
| `tsconfig.json`                          | Drops workflow excludes (`worktrees`, `prototype`, `data`, `.mastra`, `.workflow`).                                                                                                                                                                                                                                                                          |
| `eslint.config.mjs`                      | Removes workflow-only ignore entries.                                                                                                                                                                                                                                                                                                                        |
| `.github/workflows/ci.yml`, `deploy.yml` | Removes `test:unit` and `test:integration`, which do not exist after the eject.                                                                                                                                                                                                                                                                              |

## What is kept

- Product Astro code: `src/components`, `src/layouts`, `src/pages`, `src/static-data`, `src/config`, `src/styles`, `src/types`
- `src/assets` when present, including the committed `src/assets/sanity/defaults/` and `src/assets/sanity/overrides/` trees
- `src/images` with the media registry and manifest when Sanity is present
- `src/i18n` only when the site is multilingual
- Sanity product integration (`src/sanity`, including `src/sanity/cli`, `sanity.config.*`, `@sanity/client`) when present
- `public/` assets and `_headers`
- Product tests and snapshots: `tests/project/**`, `tests/utils/**`
- `astro.config.mjs`, `playwright.config.ts`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `tsconfig.json`
- `package.json`, `package-lock.json`, `README.md`, `.gitignore`, `.nvmrc`

## Post-eject validation

Run from the ejected checkout:

```bash
npm install
npm run lint
npm run typecheck
npm run build
npm run format:check
npm run test:e2e
npm run test:e2e:visual
npm run sanity:media:check
```

Then confirm there is no workflow residue:

```bash
git grep -n -E "page-spec|src/engine|src/mastra|openspec|@mastra|better-sqlite3|test:unit|test:integration" -- src tests/project package.json .github
```

The command must return nothing. Also check `npm ls --depth=0` and confirm no `@mastra/*`, `mastra`, `better-sqlite3`, or `vitest` entries remain.

## Known limits

- The security/import/code-quality/localization gates are workflow scripts and are removed. Run them before the eject (`engine:finalize` does).
- Lockfile pruning is offline and name-based. `npm install` after the eject is the source of truth.
- Hosting, DNS, and the `www` redirect are configured outside this repository.
- The eject is destructive. Always dry-run first and keep a tag or disposable clone of the pre-eject state.
