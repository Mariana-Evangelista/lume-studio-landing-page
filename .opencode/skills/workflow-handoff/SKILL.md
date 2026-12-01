---
name: workflow-handoff
description: Contract for reading the task brief, respecting file ownership and writing a valid handoff for the workflow.
metadata:
  version: 1
---

# Workflow Handoff

## Read first

- `.workflow/task.json`: task id, agent, page/section, localization, owned and read-only files, acceptance, behaviors, skills.
- The design manifest from `.workflow/task.json` (`designManifestPath`): the design contract. Every page uses the canonical `.workflow/design-manifests/<pageId>.json` path; the legacy `.workflow/design-manifest.json` is not read.
- `.workflow/design-report.json` if present: optional design summary.
- `.workflow/gate-error.json` on repair attempts: the latest failing gate and output.
- `.workflow/gate-errors.json` on repair attempts: every failure from every attempt, in order.

## Work rules

- Edit only `files.owned`; read-only files are context.
- Load only the skills listed in the task brief.
- Never run git. The workflow commits.
- Never edit package files, configs, `prototype/**`, `page-spec*`, engine, Mastra, OpenSpec or workflow scripts.
- Generated outputs (`src/config/site.ts`, `src/static-data/pages.ts`, `public/fonts/**`) belong to the sanctioned materializers; never edit them by hand. `src/styles/global.css` is generated for theme tokens and fonts but agents may edit it to add keyframes, animation utilities, base defaults and motion rules, while preserving the generated `@theme` tokens, `@font-face` rules and top-level imports. Remote Google Fonts are downloaded during `page-spec:generate` and installed locally by `npm run content:materialize`; never add a remote font link or `@import`.
- The workflow installs dependencies before the session. If a tool is missing, restore existing dependencies with `npm ci` or `npm install`; never add libraries or edit `package.json`.
- Run `npm run format`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm run check:code-quality` when the task needs them. `npm run` is allowed; do not infer that shell is unavailable from a denied `echo`, `true` or `Get-ChildItem` probe.
- Copy prototype assets into owned product folders with read/write. Never import or reference `prototype/` at runtime.
- Write the handoff as the final action. After writing it, make no more tool calls and stop; the engine runs the authoritative gates, lint, typecheck, build, code quality, behavior and visual checks.
- For landing projects, `content.pages` may be empty: pageId `index` is the implicit page backed by `content.sections` at `/`. Do not report the empty `content.pages` as missing spec; the visual gate resolves it.
- If an input that blocks the current task is missing, set `status: "blocked"` and list it in `missingSpec`. Put gaps owned by later tasks in `deviations`.
- Do not use `status: "blocked"` for a failed code gate. Keep `status: "done"` and let the engine validate and repair the code.
- Audit roles (`seo-auditor`, `qa-reviewer`, `cro-auditor`) are read-only: write only their `.workflow/*-report.json`. The engine derives the handoff for audits.

## Handoff

Write `.workflow/handoff.json`:

```json
{
  "taskId": "T2",
  "status": "done",
  "filesChanged": ["src/components/home/hero/index.astro"],
  "verification": [{ "command": "npm run lint", "exitCode": 0 }],
  "deviations": [],
  "missingSpec": [],
  "notes": "Used the manifest for spacing and motion."
}
```

If a gate failed, read `gate-errors.json` for the full history and `gate-error.json` for the latest failure, fix the cause in the same session, rerun the gate and update the handoff. Do not start a new task in the same session.
