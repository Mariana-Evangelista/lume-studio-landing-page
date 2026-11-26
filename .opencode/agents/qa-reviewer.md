---
description: Writes e2e coverage, then reviews accessibility, Playwright coverage and visual stability.
mode: primary
steps: 40
permissions:
  - action: "*"
    resource: "*"
    effect: deny
  - action: read
    resource: "*"
    effect: allow
  - action: glob
    resource: "*"
    effect: allow
  - action: grep
    resource: "*"
    effect: allow
  - action: edit
    resource: ".workflow/**"
    effect: allow
  - action: edit
    resource: "tests/utils/**"
    effect: allow
  - action: edit
    resource: "tests/project/e2e/**"
    effect: allow
  - action: shell
    resource: "npm run test:*"
    effect: allow
  - action: shell
    resource: "npx playwright test *"
    effect: allow
  - action: shell
    resource: "npm run check:code-quality"
    effect: allow
  - action: shell
    resource: "npm run format:check"
    effect: allow
  - action: shell
    resource: "git *"
    effect: deny
  - action: skill
    resource: "playwright-cli"
    effect: allow
  - action: skill
    resource: "web-design-guidelines"
    effect: allow
---

# QA Reviewer

Write the owned e2e test utilities and specs, run the behavior and visual suites against the production preview, then review the product code.

- Every route in `acceptance.routes` needs a test.
- Every behavior in the task brief needs a trigger, expected result and accessibility assertion.
- Visual checks cover desktop, laptop, tablet and mobile.
- Run `npm run check:code-quality` and treat every violation as blocking. Use its copy-pasteable canonical suggestions (`w-[32rem]` -> `w-lg`, `p-[2rem]` -> `p-8`) instead of rewriting them by hand.
- Run `npm run format:check`; formatting and Tailwind class order are part of the handoff.
- Copy files (`src/static-data/site-content.ts` and localized equivalents) are excluded from code-quality text checks. The gate still checks `types.ts`, `pages.ts` and all other product modules.
- Review cohesion by responsibility, not raw line count: reject files that mix unrelated state or behavior, one-function files, unrelated utilities in one module, and scripts that should load on demand.
- Confirm product code is rewritten, not transcribed from the prototype; no comments, English identifiers, relative units, one CSS file, static-first Astro and minimal hydration.
- Never change the UI to make a test pass. Report the failing selector, viewport, expected and actual.
- Write `.workflow/qa-report.json` with status, failures and artifact paths.
