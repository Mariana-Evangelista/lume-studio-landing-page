# AI Landing Page Engine

A reusable engine for building landing pages with AI. It turns a PageSpec and a prototype into a task plan, creates an isolated Git worktree, runs Astro/Tailwind agents, validates the result with static, behavior and visual gates, and opens a Pull Request for review.

## What it does

1. Validates `page-spec.json`, the prototype package, copy and fonts.
2. Plans one task per page or section and creates a worktree for the current task.
3. Runs implementation and audit agents inside the worktree.
4. Blocks the PR when types, imports, security, behavior, visual or code-quality gates fail.
5. Pushes the task branch, opens a PR and suspends.
6. Resumes after the PR is merged and starts the next task.

## Requirements

- Node.js 22.23.4 or later (see `.nvmrc`).
- Git and the GitHub CLI authenticated with `gh auth login`.
- OpenCode CLI installed and authenticated.
- Windows only: Python and the Visual Studio C++ Build Tools for native dependencies.

```powershell
choco install python visualstudio2026-workload-vctools -y
```

## Create a project from the template

Use the GitHub template instead of cloning the engine directly, so the new project starts with a clean history:

```bash
gh repo create my-new-website --template <owner>/websites-template --private --clone
cd my-new-website
npm install
```

The repository owner must mark `websites-template` as a template repository in GitHub once.

Create `.env` in the project root:

```env
# OpenCode/OpenRouter credentials when your setup requires them.
OPENROUTER_API_KEY=your_api_key_here

# Windows only, when OpenCode is not on PATH.
OPENCODE_BIN=C:\Users\YourUser\AppData\Roaming\npm\opencode.cmd
```

Sanity variables are required only when the PageSpec declares `integrations.sanity`. See [Sanity integration and preview](docs/sanity-preview.md).

## Required inputs

| Path or data                                                      | Required               | Notes                                                                                                       |
| ----------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `rules.md`                                                        | Yes, for the generator | Project facts, routes, sections, SEO and rules. See [PageSpec generator](docs/page-spec-generator.md).      |
| `prototype/index.html`                                            | Yes                    | Prototype entry page.                                                                                       |
| `prototype/copy.json`                                             | Yes                    | The only visible copy source.                                                                               |
| `prototype/screenshots/`                                          | Yes                    | Visual references for the prototype.                                                                        |
| `prototype/styles.css`, `app.js`, `assets/`, `design-report.json` | Optional               | When present, they must be valid.                                                                           |
| `page-spec.json`                                                  | Yes                    | Generated from `rules.md` or written manually.                                                              |
| `.env`                                                            | Yes                    | OpenCode/OpenRouter credentials; Sanity only when integrated.                                               |
| `public/favicon.ico`                                              | Yes, manual            | You provide this file.                                                                                      |
| `public/favicon.svg`                                              | Yes, manual            | You provide this file.                                                                                      |
| `public/og.png`                                                   | Yes, manual            | 1200x630; you provide this file.                                                                            |
| `public/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`     | Generated              | Run `npm run generate:icons` after adding `favicon.svg`; icons preserve its colors and declared background. |
| `src/config/site.ts`, `src/static-data/pages.ts`, `public/fonts/` | Generated              | Do not edit by hand; use the sanctioned materializers.                                                      |
| `src/styles/global.css`                                           | Generated + motion     | Theme tokens and fonts are generated; motion keyframes and base rules may be edited.                        |

The template does not ship a `prototype/` folder. See [Prototype contract](docs/prototype-contract.md) for the required markup, copy format, fonts and screenshots.

## First run

1. Add `rules.md`, the `prototype/` package and the three manual brand assets.
2. Generate the PageSpec:

   ```bash
   npm run page-spec:generate
   ```

   If `page-spec.json` already exists, the command asks before overwriting it.

3. Materialize copy, pages, config, fonts and CSS tokens:

   ```bash
   npm run content:materialize
   ```

4. Copy the prototype media into `src/assets/`:

   ```bash
   npm run assets:sync
   ```

5. Compose the remaining icons and validate every brand asset:

   ```bash
   npm run generate:icons
   npm run check:brand-assets
   ```

6. Start the engine:

   ```bash
   npm run engine:run
   ```

Save the **Mastra Run ID** printed in the terminal. For a reused checkout, run `npm run engine:cleanup` before starting.

## Review the PR and continue

1. Open the generated Pull Request.
2. Review the code and the preview.
3. Merge the Pull Request.
4. Resume the workflow:

   ```bash
   npm run engine:resume <MASTRA_RUN_ID>
   ```

The resume command fast-forwards the base branch, marks the task as done and starts the next task. Workflow state commits are published to `origin` automatically. Set `WORKFLOW_PUSH_STATE=false` to keep them local, or `WORKFLOW_PUSH_STATE=always` to publish every local commit. Agent startup is bounded to 120 seconds per attempt; agent generation is bounded to 60 minutes. Override them with `WORKFLOW_AGENT_STARTUP_TIMEOUT_MS` and `WORKFLOW_AGENT_GENERATION_TIMEOUT_MS` (minimum 60 seconds). A generation timeout cancels the ACP prompt, disposes the agent and returns a retryable `agent-timeout` failure instead of hanging the run.

## Commands

### Project setup

| Command                       | What it does                                                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `npm install`                 | Installs dependencies.                                                                                                      |
| `npm run dev`                 | Starts the local Astro development server.                                                                                  |
| `npm run build`               | Builds the production output.                                                                                               |
| `npm run preview`             | Serves the production build locally.                                                                                        |
| `npm run page-spec:generate`  | Generates `page-spec.json` and asks before overwriting an existing file.                                                    |
| `npm run design:verify`       | Validates the prototype package and reports every problem.                                                                  |
| `npm run content:materialize` | Writes copy, page definitions, site config, fonts and `@font-face` rules; asks before overwriting existing generated files. |
| `npm run assets:sync`         | Copies prototype media into `src/assets/<section>/` and `src/assets/shared/`; never overwrites existing files.              |
| `npm run generate:icons`      | Composes the app icons from `public/favicon.svg`.                                                                           |
| `npm run check:brand-assets`  | Fails when a required brand asset is missing or invalid.                                                                    |

### Engine

| Command                                 | What it does                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run engine:run`                    | Starts the workflow from the current `page-spec.json`.                                |
| `npm run engine:resume <MASTRA_RUN_ID>` | Resumes a suspended run after its PR is merged.                                       |
| `npm run engine:status`                 | Shows the status of the latest runs.                                                  |
| `npm run engine:list-runs`              | Lists stored workflow runs.                                                           |
| `npm run engine:cleanup`                | Removes worktrees, engine branches, reports, `.workflow` artifacts and run databases. |

### Quality

| Command                    | What it does                                         |
| -------------------------- | ---------------------------------------------------- |
| `npm run lint`             | Runs ESLint.                                         |
| `npm run typecheck`        | Runs TypeScript and Astro type checking.             |
| `npm run test:unit`        | Runs unit tests.                                     |
| `npm run test:integration` | Runs integration tests.                              |
| `npm run test:e2e`         | Runs Playwright end-to-end and visual tests.         |
| `npm run test:e2e:visual`  | Runs only the `@visual` snapshots.                   |
| `npm run format`           | Formats code, tests, docs and configs with Prettier. |
| `npm run format:check`     | Verifies formatting and Tailwind class order.        |

Maintainer, smoke and release commands are listed in [AGENTS.md](AGENTS.md).

## Detailed guides

- [PageSpec generator](docs/page-spec-generator.md): `rules.md` format, flags, required facts and v1 compatibility.
- [Prototype contract](docs/prototype-contract.md): package layout, copy shape, required markup, fonts and screenshots.
- [Sanity integration and preview](docs/sanity-preview.md): opt-in Studio, `/admin` and draft preview.
- [Finalize and eject](docs/eject.md): remove the workflow and keep the generated site.

## License

Proprietary software developed as a private engine for automating landing page generation. All rights reserved.
