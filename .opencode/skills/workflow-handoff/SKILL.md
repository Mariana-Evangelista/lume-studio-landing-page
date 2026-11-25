---
name: workflow-handoff
description: Contract for reading the task brief, respecting file ownership and writing a valid handoff for the workflow.
metadata:
  version: 1
---

# Workflow Handoff

## Read first

- `.workflow/task.json`: task id, agent, page/section, localization, owned and read-only files, acceptance, behaviors, skills.
- The design manifest from `.workflow/task.json` (`designManifestPath`): the design contract. Multi-page builds use `.workflow/design-manifests/<pageId>.json`.
- `.workflow/design-report.json` if present: optional design summary.
- `.workflow/gate-error.json` on repair attempts: the exact failing gate and output.

## Work rules

- Edit only `files.owned`; read-only files are context.
- Load only the skills listed in the task brief.
- Never run git. The workflow commits.
- Never edit package files, configs, `prototype/**`, `page-spec*`, engine, Mastra, OpenSpec or workflow scripts.
- If a required file, copy key or design token is missing, set `status: "blocked"` and list it in `missingSpec`.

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

If a gate failed, read `gate-error.json`, fix the cause in the same session, rerun the gate and update the handoff. Do not start a new task in the same session.
