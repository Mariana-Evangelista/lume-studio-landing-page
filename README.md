<div align="center">

# ✨ Lume Studio

**A landing page for a Pilates studio in Austin, Texas.** The page explains the studio's offering, helps visitors choose a class format, and guides them to book an introductory class.

**[View the live site](https://lumestudio.mevangelista.com/)**

![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![Sanity](https://img.shields.io/badge/Sanity-CMS-F03E2F?logo=sanity&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI%2FCD-2088FF?logo=githubactions&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-deploy-000000?logo=vercel&logoColor=white)

[https://github.com/user-attachments/assets/a91cab5b-481d-443d-af37-094a31407312](https://github.com/user-attachments/assets/a91cab5b-481d-443d-af37-094a31407312)

<img width="1874" height="964" alt="Lume Studio presentation poster" src="https://github.com/user-attachments/assets/f44b0649-89bd-4e05-b6ef-765925d17cc5" /> </div>

---

> **Concept project:** Lume Studio is a fictional client created as a portfolio project. Names, prices, testimonials, and contact details on the site are illustrative.

## The problem

Lume Studio is an independent Pilates studio offering equipment-based classes, private sessions, and small groups. It aims to provide a more personal experience than a conventional gym, with attentive instructors and a calm, welcoming environment.

But the studio only has an Instagram presence. Interested visitors have to message the studio to ask basic questions: what classes are available, how much they cost, where the studio is, whether beginners are welcome, and how to book. Many ask one or two questions and disappear before booking, while the team spends time answering the same questions again and again.

| Problem | Impact |
| --- | --- |
| No dedicated website | Instagram becomes the only source of information |
| Information scattered across posts and messages | The offering is difficult to understand |
| Manual answers to recurring questions | The team spends time on repetitive inquiries |
| No clear path to booking | Interested visitors do not know how to get started |
| Little information about instructors | Fewer reasons to trust the studio |

The landing page brings everything together and creates a direct path to an introductory class, especially for people who are new to Pilates.

## Who the page is for

**Sarah Mitchell, 32**, is a full-time professional with a busy routine who is looking for an activity she can stick with. She discovers studios through Instagram, Google, and recommendations.

Sarah may never have tried Pilates and is unsure which class to choose. Before booking, she wants to know what to expect and feel confident that she will receive personal attention. Her main concern is: *“I don't know if this studio is right for beginners or worth the investment.”*

The page is designed to answer that question without requiring her to start a conversation.

## How the page guides a first-time visitor

| # | Step | What the visitor learns |
| --- | --- | --- |
| 1 | Discover | The studio's approach and what makes its classes more personal |
| 2 | Choose | The available class formats and who each one is for |
| 3 | Prepare | What to expect before and during a first visit |
| 4 | Build trust | Who the instructors are and what other clients say |
| 5 | Get answers | Pricing, practical details, and frequently asked questions |
| 6 | Book | How to reserve an introductory class or get in touch |

## Features

**Visitors**

- Responsive single-page layout with anchor navigation (internal links to each section).

- Sections for classes, first visits, instructors, testimonials, pricing, and FAQs.

- Booking calls to action in the hero and repeated at key points throughout the page.

- Semantic structure, image alt text, and keyboard-accessible interactions.

- SEO and social-sharing metadata.

**Editors**

- Sanity Studio (the CMS editing interface) at `/admin`, with access controlled through Sanity project membership and permissions.

- Structured editing for copy and images, without changing components.

- **Presentation** tab, which shows the site inside the Studio in draft or published mode, with visual editing.

- **Publish status** tab to track publishing progress.

## Design decisions

1. **Make the next action obvious.** Visitors can always find where to click to book.

1. **Lead with concrete information.** Use studio photography and clear details—class formats, pricing, and what to expect—instead of generic gym imagery and vague promises.

1. **Reduce friction on mobile**, where much of the discovery happens.

1. **Use visual hierarchy that supports scanning**, with concise copy and consistent sections.

1. **Build accessibility in from the start**, rather than treating it as a final adjustment.

The visual direction aims for a calm, welcoming, premium feel, with a warm neutral palette, restrained typography, generous spacing, and subtle interactions. It avoids the look of a generic gym template.

## How publishing works

The public landing page uses content and assets versioned in the repository. It does **not** query Sanity when someone visits the site. This keeps the published page static while editors manage content through the CMS.

| # | Who | What happens |
| --- | --- | --- |
| 1 | Editor | Updates copy or images in Sanity |
| 2 | Editor | Reviews the draft in **Presentation** and compares it with the published version |
| 3 | Editor | Publishes; the pipeline (an automated sequence of checks and deployment steps) starts, and progress appears in **Publish status** |
| 4 | Pipeline | Promotes content and media to the repository and runs checks, tests, and the build |
| 5 | Pipeline | Verifies the deployment and promotes it to production on Vercel |

Publishing can be manual or automatic, depending on the project configuration.

## Challenges and decisions

### ✍️ How can the studio team manage content without making the site depend on the CMS?

The team needs to update copy, prices, and photos without asking a developer. But a landing page that fetches content from a CMS on every visit can be slower and depends on another service being available, even though the page's job is to convert visitors.

**Solution:** Sanity is only the **editorial interface**. When someone publishes, the pipeline promotes approved copy and images to versioned files in the repository (`static-data/` and `assets/sanity/`), and Astro generates the static site from them. Visitors never query Sanity, and the entire site can be rebuilt from Git.

### 👀 How can editors review a change before it goes live?

In a traditional CMS, editors fill in fields and only see the result after publishing. A copy error or poorly cropped photo could reach the public before anyone notices.

**Solution:** The Sanity Studio's **Presentation** tab renders the actual page (`/preview`) in two perspectives, **draft** and **published**, so editors can compare a change with the current version. With visual editing, an editor can click an element on the page to update it and review everything in context.

### 🚦 How can a non-technical editor publish without worrying about breaking the site?

If publishing is just a button, every content change becomes a production change. Without validation, an image missing alt text or an empty field could break the page or harm accessibility.

**Solution:** Publishing starts an **automated GitHub Actions pipeline** that validates promoted content and media, then runs lint (code quality analysis), type checking, the build, and **Playwright end-to-end tests** (which simulate real use of the page in a browser). During deployment, the preview and production URLs are checked before the version is promoted on Vercel. Each step's progress appears in the **Publish status** tab, so editors can follow the process without leaving the Studio.

### 🖼️ How can images stay accessible and reproducible?

On a wellness site, photos carry much of the message. If alt text is optional, it can be forgotten, and images that exist only in the CMS make the build difficult to reproduce.

**Solution:** Media is promoted to the repository along with a **manifest** that stores each file's metadata. Sanity requires alt text for **content images**, while **decorative images** require an empty `alt` field so screen readers can ignore them. Offline checks validate the manifest and versioned files without depending on Sanity.

## Project structure

```
src/
├── components/
│   ├── sections/              # Landing page sections
│   └── ui/                    # Shared interface components
├── config/                    # Site metadata and deployment configuration
├── layouts/                   # Astro layouts and SEO metadata
├── pages/
│   ├── index.astro            # Public landing page
│   ├── admin/                 # Embedded Sanity Studio
│   ├── preview/               # Draft and published content preview
│   └── api/sanity/            # Publishing and deployment status endpoints
├── sanity/
│   ├── studio/                # Structure, schemas, and publishing status
│   ├── preview/               # Preview and visual editing
│   └── cli/                   # Content and media promotion and validation
├── static-data/               # Public page copy
├── assets/sanity/             # Default and promoted Sanity media
└── styles/                    # Tailwind theme and global styles

.github/workflows/
├── ci.yml                     # Quality checks and end-to-end tests
└── deploy.yml                 # Content promotion and production deployment
```

## Technical highlights

| Decision | Why it matters |
| --- | --- |
| Astro static output with React islands only where needed | Fast pages with JavaScript only where interaction is required |
| SEO and social-sharing metadata | Helps the site appear in search and look good when links are shared |
| Semantic HTML, alt text, and keyboard navigation | Accessibility is part of the foundation, not a final patch |

## Metrics

<img width="1892" height="930" alt="Lighthouse report with scores of 100 in Performance, Accessibility, Best Practices, and SEO" src="https://github.com/user-attachments/assets/96d84994-d47c-4a89-991f-455e649817d6" /> <img width="951" height="810" alt="WCAG accessibility report with a score of 100/100" src="https://github.com/user-attachments/assets/1823bb3b-3f89-449c-8a64-5082f147f1dc" />

| Test | Result |
| --- | --- |
| Lighthouse: Performance | 100 |
| Lighthouse: Accessibility | 100 |
| Lighthouse: Best Practices | 100 |
| Lighthouse: SEO | 100 |
| WCAG report ([Friendly Captcha](https://friendlycaptcha.com)) | 100/100, with no automated A/AA failures |

Lighthouse results were the same on **desktop and mobile**.

**Test conditions:** Only the Lighthouse SEO check was run locally. Astro's preview server served the production build with `noindex` (an instruction that prevents search engines from indexing a page) disabled, so the test ran against the built site rather than the development server.

## Stack

**Frontend:** Astro · TypeScript · Tailwind CSS · React (islands)

**Content:** Sanity Studio · Sanity Client · versioned copy and media

**Quality:** Playwright · ESLint · Prettier · Astro type checking

**Infrastructure:** GitHub Actions · Vercel

## Running locally

**Requirements:** Node.js 22.23.4 or later and npm.

```bash
git clone https://github.com/Mariana-Evangelista/lume-studio-landing-page.git
cd lume-studio-landing-page
npm install
npm run dev
```

<details>
<summary><strong>Available scripts</strong></summary>

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Builds the site |
| `npm run preview` | Serves the build locally for review |
| `npm run lint` / `lint:fix` | Checks or fixes lint issues |
| `npm run typecheck` | Checks Astro and TypeScript |
| `npm run test:e2e` | Runs end-to-end tests with Playwright |
| `npm run format` / `format:check` | Formats or checks formatting |

</details>

Sanity Studio, preview, and publishing workflows require environment variables and credentials.

## Credits

Concept portfolio project created by **Mariana Evangelista**.
