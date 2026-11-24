# Workflow v2 baseline

Captured before the v2 migration on 2026-11-24.

- Base commit: `bcbf2f9`
- Baseline tag: `pre-workflow-v2`
- Working branch: `workflow/v2`
- Node.js: `v24.22.1`
- Package manager: npm

## Gate results

| Gate | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` | pass |
| Typecheck | `npm run typecheck` | pass, 0 errors |
| Build | `npm run build` | pass, `output: "server"` |
| Unit | `npm run test:unit` | 5 files, 30 tests pass |
| Integration | `npm run test:integration` | 4 files, 11 tests pass |

## Known baseline behavior

The build uses Astro `output: "server"` and only prerenders `/robots.txt` and
`/sitemap.xml`. It does not emit `dist/index.html`, which confirms the planned
gap between the current output mode and the SEO gate.
