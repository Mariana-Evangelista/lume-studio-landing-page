# PageSpec rules

Copy this file to `rules.md` and replace every value. The generator may use only the facts below; missing facts are reported as errors instead of being guessed.

## Project

- id: acme-saas
- name: ACME SaaS
- siteType: landing
- baseUrl: https://acme.com

## Locales

- defaultLocale: en
- locales: en

## Routes

- /

## Sections

| id       | type     | order | copyKey  |
| -------- | -------- | ----- | -------- |
| hero     | hero     | 0     | hero     |
| features | features | 1     | features |

## Rules

- Never link placeholder contact details.
- Keep the background video lightweight.
- The primary CTA opens in a new tab.

## SEO

- title: ACME SaaS
- description: The platform for teams that want to deliver faster.
- canonical: https://acme.com/
- robots: index,follow

## Libraries

- allowed: astro, react, react-dom, react-icons
- forbidden: jquery

## Deployment

- mode: static

## Acceptance

- routes: /
- requiredSelectors:
- visualTolerance: 0.1
- maxRepairAttempts: 3
