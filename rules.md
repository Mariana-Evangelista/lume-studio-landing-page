## Project

- id: lume-studio
- name: Lume Studio - Pilates
- siteType: landing
- baseUrl: https://lumestudio.mevangelista.com

## Locales

- defaultLocale: en
- locales: en

## Routes

- /

## Sections

| id                 | type               | order | copyKey            |
| ------------------ | ------------------ | ----- | ------------------ |
| header             | header             | 0     | header             |
| hero               | hero               | 1     | hero               |
| about-introduction | about-introduction | 3     | about-introduction |
| about-classes      | about-classes      | 4     | about-classes      |
| about-first-visit  | about-first-visit  | 5     | about-first-visit  |
| about-instructors  | about-instructors  | 6     | about-instructors  |
| about-testimonials | about-testimonials | 7     | about-testimonials |
| pricing            | pricing            | 8     | pricing            |
| faq                | faq                | 9     | faq                |
| visit-details      | visit-details      | 10    | visit-details      |
| footer             | footer             | 11    | footer             |

## SEO

- title: Lume Studio - Pilates
- description: Pilates that meets you where you are.
- canonical: https://lumestudio.mevangelista.com
- robots: noindex,follow

## Libraries

- allowed: astro, react, react-dom, react-icons, sanity, shadcn, @sanity/client, @sanity/astro, @astrojs/vercel
- forbidden: jquery

## Deployment

- mode: static
- deploy in Vercel
- sanity integration: true

## Acceptance

- routes: /
- visualTolerance: 0.1
- maxRepairAttempts: 3

## Rules

- Background video should not affect performance
- CTA url in a new tab: https://tally.so/r/1WVXyO
- Sanity is to be used only for text, pricing, contact and visit information, and smaller images (video cannot be changed)
- Contact information is fake and should not lead to any page.
- This project need to be no index page, but the seo need to be configured for portfolio.
