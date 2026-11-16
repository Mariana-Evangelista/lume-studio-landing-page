# Tasks for add-lume-studio-landing

## Install Astro, Tailwind and brand theme tokens

- [x] 1.1 [section:global] Set up the Astro + Tailwind project shell and encode the brand as design tokens, not ad-hoc styles. Create the Astro config with the Tailwind Vite plugin, `security.csp` enabled with hashes (never `'unsafe-inline'` in `script-src`), and a `prefetch`/`compressHTML` setup. In `src/styles/global.css` declare an `@theme` block mirroring `brand.tokens` exactly: colors (primary, primary-foreground, primary-deep, primary-soft, surface, surface-raised, surface-warm, muted, muted-foreground, foreground, border, error, video-overlay), radii (none/sm/md/lg/xl/full), spacing scale, shadows xs–lg, and font families sans/serif/mono. Self-host Montserrat and Cormorant Garamond with `@font-face` (font-display: swap, preloaded woff2) and expose `--header-h`. Add global base styles: warm ivory page ground, charcoal text, `:focus-visible` ring, `::selection`, `prefers-reduced-motion` reset, `html { scroll-behavior }` guarded by reduced motion, and `scroll-margin-top: calc(var(--header-h) + 0.75rem)` for `section[id]`. Aesthetic direction to hold: calm warm editorial boutique Pilates (ivory ground, white raised surfaces, sand bands, clay accents), Cormorant Garamond only for main titles plus italic serif for the intro lead, testimonial quotes and footer promise; Montserrat for body, UI and labels. No arbitrary values when a canonical utility or token exists; relative units over px.

**Files:** package.json, astro.config.mjs, src/styles/global.css, src/styles/fonts.css, src/config/theme.ts, public/fonts/

**Acceptance:**
- `@theme` exports every token in `brand.tokens` with matching hex/rem/shadow values and no renamed or extra palettes
- Serif is applied only to main titles, the intro lead, testimonial quotes and the footer promise; all UI/label text is Montserrat
- No `<style>` blocks or `style=""` attributes are introduced; styling uses Tailwind utilities and theme tokens only
- `section[id]` carries the spec anchor offset and reduced motion disables smooth scrolling and entrance transitions
- `npm run lint`, `npm run typecheck` and `npm run build` pass

## Type and validate the PageSpec, add the copy resolution layer

- [ ] 1.2 [section:global] Make `page-spec.json` the single source of truth for structure and copy. Add precise TypeScript types in `src/types/page-spec.ts` for project, brand tokens, sections, behaviors, assets, SEO, notFound, integrations and acceptance, plus a Zod schema in `src/config/page-spec.schema.ts` that validates the JSON at build time and fails the build with a readable error on drift. Implement `src/i18n/page-spec.ts` exposing `getPageSpec()` and a typed `copyFromSpec` helper, `src/i18n/locale.ts` for the single `en-US` locale, and `src/i18n/index.ts` re-exporting the section copy modules. Each later section task adds `src/i18n/sections/<sectionId>.ts` that resolves its typed content through `copyFromSpec` — no per-locale files, no parallel copy registry, no literal strings in components.

**Files:** src/types/page-spec.ts, src/config/page-spec.schema.ts, src/config/page-spec.ts, src/i18n/page-spec.ts, src/i18n/locale.ts, src/i18n/index.ts, tests/unit/page-spec.test.ts

**Acceptance:**
- The schema validates the committed `page-spec.json` and a deliberately broken fixture fails with a actionable message
- `copyFromSpec` returns fully typed section copy; missing required keys fail at build rather than rendering empty strings
- No component, layout or test contains a user-facing literal — a grep for known spec strings outside `page-spec.json` finds no matches
- Only `en-US` routing exists; there are no `en.ts`/`pt.ts` files or duplicated per-locale copy modules
- Unit tests cover schema validation and copy resolution, and `npm run test:unit` passes

## Base layout shell, section primitives and shared config

- [ ] 1.3 [section:global] Create `src/layouts/BaseLayout.astro` (document skeleton, skip link, `<main>` landmark, header/footer slots, global CSS import) and a `Section` primitive in `src/components/layout/Section.astro` that applies the section rhythm (ivory surface, sand `surface-warm` band variant, generous vertical spacing, max line length under 80 characters) and exposes the section `id` for anchors. Add shared UI primitives in `src/components/ui/`: `Container.astro`, `Button.astro` (compact pill: primary, outlined/quiet, and light-on-primary variants sized to a 44px minimum target), `Eyebrow.astro` (sentence case, restrained tracking — not all-caps decoration), and `SectionHeading.astro`. Put site-level constants in `src/config/site.ts` (base URL, canonical, og image, robots) and link destinations in `src/config/links.ts` (`BOOKING_URL` from the `booking-cta` behavior, the Tally placeholder). Keep rendering, copy, routing, SEO and assets separated.

**Files:** src/layouts/BaseLayout.astro, src/components/layout/Section.astro, src/components/layout/Container.astro, src/components/ui/Button.astro, src/components/ui/Eyebrow.astro, src/components/ui/SectionHeading.astro, src/config/site.ts, src/config/links.ts

**Acceptance:**
- Layout renders header, main and footer landmarks with a working skip link to `#main`
- `Button` renders an `<a>` when given `href` and exposes `data-booking-cta` through a prop, never duplicating the destination string across sections
- Shared primitives use only theme tokens and Tailwind utilities, with 44px minimum touch targets on interactive elements
- Section vertical rhythm and sand/ivory banding match the desktop, tablet and mobile reference prototypes
- `npm run lint`, `npm run typecheck`, `npm run check:imports` pass

## SEO head, metadata and structured data from the PageSpec

- [ ] 1.4 [section:global] Implement `SeoHead.astro` and `StructuredData.astro` and wire them into `BaseLayout`. Emit title, description, canonical, keywords and `robots` strictly from `seo` in the PageSpec (currently `noindex,nofollow until real business facts, destination URLs and domain are approved`) — do not hardcode a permissive robots value. Emit Open Graph and Twitter tags with `summary_large_image` and an absolute 1200x630 image URL resolved from `seo.ogImage`. Emit the `HealthClub` JSON-LD block from `seo.structuredData` via `<script type="application/ld+json">` and confirm it passes the CSP hash flow. This is a single-locale site: emit canonical only and do not invent hreflang alternates or locale routes.

**Files:** src/components/seo/SeoHead.astro, src/components/seo/StructuredData.astro, src/layouts/BaseLayout.astro, src/config/site.ts, tests/unit/seo.test.ts

**Acceptance:**
- Rendered head contains exactly one title, meta description, canonical, robots (`noindex,nofollow`), og:title/description/image/url/type and twitter:card `summary_large_image`
- OG image resolves to an absolute 1200x630 URL, not the raw `/src/assets/...` path
- JSON-LD `HealthClub` is valid JSON derived from the spec and renders without a CSP violation
- No hreflang links or locale route variants are emitted for this single-locale project
- `npm run build` succeeds with the CSP enabled and `npm run test:unit` passes

## Server-side Sanity read layer with allowlisted overrides

- [ ] 2.1 [section:global] Add `@sanity/client` and `@sanity/image-url` to `libraries.allowed` in `page-spec.json`, install them, and build the server-side overlay: `src/sanity/client.ts` (credentials from `SANITY_READ_TOKEN` only, never exposed to the client), `src/sanity/queries.ts` (a single document query for allowlisted section copy and supporting images), `src/sanity/allowlist.ts` (the only fields Sanity may override: visible text and supporting-image slots per section — never structure, routes, SEO, layout, links or technical settings), and `src/sanity/resolver.ts`, which validates responses with Zod, ignores unknown/unauthorized fields, and falls back to PageSpec defaults for missing or invalid values. When `projectId`/`dataset` are still `REPLACE_WITH_*` placeholders or the fetch fails, the resolver returns PageSpec defaults and the build still succeeds. Components must never query Sanity directly. Add `.env.example` documenting the three env vars from `integrations.sanity`.

**Files:** src/sanity/client.ts, src/sanity/queries.ts, src/sanity/allowlist.ts, src/sanity/resolver.ts, src/i18n/page-spec.ts, .env.example, page-spec.json, tests/unit/sanity-resolver.test.ts

**Acceptance:**
- Sanity is fetched only in server-side code; no token or client instance reaches the browser bundle
- Invalid, out-of-allowlist or unreachable Sanity data renders the PageSpec default and never throws during build
- Only allowlisted visible text and supporting-image slots can change; structure, routes, SEO fields and link destinations remain PageSpec-owned
- Build succeeds with placeholder project/dataset values and with no env vars set
- Unit tests cover override, rejection and fallback paths; `npm run test:unit` and `npm run typecheck` pass

## Sanity Studio schema and the /admin route

- [ ] 2.2 [section:global] Stand up the editorial surface required by `acceptance.routes`: `/admin`. Add `sanity.config.ts` and a Studio schema in `src/sanity/schemas/` limited to the allowlisted content (per-section copy fields and supporting images with required alt text), then render Studio at `/admin` so the route builds and prerenders per the acceptance list. Keep the Studio independent of site routing and layout: it must not be able to create pages, change section order, edit SEO, or edit links. Document the placeholder project/dataset env handoff in the README so the studio connects once real credentials exist.

**Files:** sanity.config.ts, src/pages/admin/index.astro, src/sanity/schemas/index.ts, src/sanity/schemas/sectionCopy.ts, src/sanity/schemas/supportingImage.ts, README.md

**Acceptance:**
- `/admin` resolves and is included in the prerendered build output, matching `acceptance.routes`
- Schema fields map one-to-one onto the resolver allowlist; there is no field for structure, routes, SEO, layout or links
- Image fields require alt text and are typed for `@sanity/image-url` transforms
- The site pages render unchanged when Studio credentials are absent
- `npm run build` and `npm run check:imports` pass

## [section:header] Build the sticky header with About dropdown and mobile menu

- [ ] 3.1 [section:header] Implement the full header vertical slice under `src/components/header/`: `index.astro` (sticky shell, height variable, scroll-shadow behavior past 8px), `HeaderRow.astro` (logo left, centered desktop navigation, compact booking CTA right), `AboutDropdown.astro` (click/hover/focus toggle, `aria-expanded`, Escape returns focus to the toggle, arrow keys cycle the five links) and `MobileMenu.astro` (quiet outlined 40x40 toggle with accessibility label, full-screen panel matching the open-menu prototype, Escape closes, link selection closes and navigates to its anchor). Resolve all strings through `src/i18n/sections/header.ts` from `copyFromSpec`. CTA uses the shared booking link with `data-booking-cta`. Anchor targets get the spec scroll offset so headings clear the sticky bar. Keep the visual restraint of the prototypes: fine divider, no heavy shadow, no decorative chrome.

**Files:** src/components/header/index.astro, src/components/header/HeaderRow.astro, src/components/header/AboutDropdown.astro, src/components/header/MobileMenu.astro, src/components/header/useHeaderShadow.ts, src/i18n/sections/header.ts, src/styles/global.css

**Acceptance:**
- Desktop navigation is centered between logo and CTA with the brand/section breakpoint at 1024px; below it the mobile toggle replaces the nav
- About Us submenu opens via click, hover and focus, announces state, closes on Escape returning focus to the toggle, and cycles links with arrow keys
- Mobile panel opens and closes with the toggle, closes on Escape and on link selection, and matches the open-menu reference at mobile width
- Header becomes subtly shadowed only after 8px of scroll and gains no state that is conveyed by shadow alone
- All header strings resolve from `page-spec.json`; header and mobile CTAs share the same destination and `data-booking-cta`
- Anchor navigation leaves the target heading visible below the sticky header; keyboard focus rings are visible

## [section:hero] Cinematic full-bleed video hero

- [ ] 4.1 [section:hero] Build the hero slice in `src/components/hero/`: `index.astro` (`#hero`, full-bleed, centered content, no facts row), `HeroVideo.astro` (local `hero-presentation-video.mp4` with `autoplay muted loop playsinline`, `aria-hidden`, poster from `fallback-poster.jpg`, 115% centered overscan crop to hide the source watermark, directional warm-dark `video-overlay` scrim tuned for WCAG AA) and `HeroContent.astro` (eyebrow, serif main title, supporting paragraph, primary and secondary CTAs). Respect `prefers-reduced-motion`: no autoplay, poster shown as the static hero. One orchestrated staggered opacity/translate entrance only — no per-section scroll spectacle. Resolve copy through `src/i18n/sections/hero.ts`. Primary CTA carries `data-booking-cta`; secondary CTA scrolls to the studio introduction.

**Files:** src/components/hero/index.astro, src/components/hero/HeroVideo.astro, src/components/hero/HeroContent.astro, src/components/hero/hero-entrance.ts, src/i18n/sections/hero.ts

**Acceptance:**
- Video autoplays, is muted, loops, is inline, decorative (`aria-hidden`, empty alt path) and cropped via 115% overscan with no visible watermark
- Overlay copy stays legible and meets WCAG AA contrast over the brightest and darkest frames of the supplied video
- With `prefers-reduced-motion: reduce` the video does not autoplay and the poster renders statically; the entrance animation is disabled
- Exactly one primary and one secondary CTA render above the fold at 390x844, tablet and 1440x1000, with 44px minimum targets
- Copy comes only from `page-spec.json` through `src/i18n/sections/hero.ts`

## [section:about-introduction] Studio introduction image-and-copy block

- [ ] 5.1 [section:about-introduction] Build `src/components/about/introduction/index.astro` plus an `AboutIntroMedia.astro` that renders `studio-structure.png` through `astro:assets` with a 3:2 cover crop, no distortion and the spec alt text. Layout: 7fr image / 5fr copy on desktop, vertically centered; on mobile the copy comes first, then the image. Include eyebrow, serif heading, subheading, italic serif lead and the two body paragraphs at a sub-80-character measure with relaxed leading. Resolve copy and alt through `src/i18n/sections/about-introduction.ts`. Section banding stays calm — no card wrapper, no drop shadow, no decorative ornament.

**Files:** src/components/about/introduction/index.astro, src/components/about/introduction/AboutIntroMedia.astro, src/i18n/sections/about-introduction.ts

**Acceptance:**
- Desktop grid is 7/5 with vertical centering; tablet and mobile stack copy-first exactly as the prototypes show
- Image renders as an optimized local asset with 3:2 aspect ratio, `object-fit: cover`, no distortion and the spec alt text
- Lead uses italic serif and body uses Montserrat with a line length under 80 characters
- No literal copy exists outside `page-spec.json`
- Section renders without overlapping the sticky header when reached by anchor

## [section:about-classes] Three class cards linked to pricing

- [ ] 5.2 [section:about-classes] Build `src/components/about/classes/` with `index.astro`, `ClassCard.astro` and `ClassCardMedia.astro`. Render three cards from the spec (`01`–`03`, real sequence so numerals are information, not decoration) with number, title, description, CTA and its local image (`class-small-group.jpg`, `class-private.jpg`, `class-trial.jpg`) at a natural grade — no filters, no photo-altering hover. Grid: single column on mobile, two on tablet, three on desktop. Each CTA is an in-page link that scrolls to the matching pricing card and uses link text that identifies its destination. Resolve copy through `src/i18n/sections/about-classes.ts`. Reserve an `id` per card so pricing anchors match.

**Files:** src/components/about/classes/index.astro, src/components/about/classes/ClassCard.astro, src/components/about/classes/ClassCardMedia.astro, src/i18n/sections/about-classes.ts

**Acceptance:**
- Cards render 1 / 2 / 3 across mobile / tablet / desktop with equal card rhythm and no stretched or cropped-deformed images
- Each card CTA navigates to its corresponding pricing card and the target heading clears the sticky header
- Images render at natural grade with no CSS filter, duotone or hover treatment
- No beginner badges are introduced (spec forbids them) and numerals are the only decorative-sequence element
- Copy and alt text resolve only from `page-spec.json`

## [section:about-first-visit] Three-step first-visit sequence

- [ ] 5.3 [section:about-first-visit] Build `src/components/about/first-visit/` with `index.astro` and `StepItem.astro`. Render the three steps as horizontal columns on desktop with emphasized serif numerals and stacked steps below 1024px, connected by a fine divider rather than heavy cards. Include eyebrow, heading, intro and the step copy. Deliberately omit any "what to bring" block. Resolve copy through `src/i18n/sections/about-first-visit.ts`. Keep the layout airy and editorial — the numerals should read as an ordered sequence, which they genuinely are.

**Files:** src/components/about/first-visit/index.astro, src/components/about/first-visit/StepItem.astro, src/i18n/sections/about-first-visit.ts

**Acceptance:**
- Three columns with serif numerals at or above 1024px and a stacked, readable order below 1024px
- No "what to bring" block, badge row or extra card chrome appears
- Step order is semantic in the DOM and reading order matches visual order on every breakpoint
- Copy comes only from `page-spec.json`

## [section:about-instructors] Two instructor profiles

- [ ] 5.4 [section:about-instructors] Build `src/components/about/instructors/` with `index.astro`, `InstructorCard.astro` and `InstructorPortrait.astro`. Render two profiles with square portraits (`object-fit: cover`, no distortion, natural grade, no filter or photo-altering hover), name, role and bio. Before binding images, verify which supplied file corresponds to Emily Carter and which to James Brooks (the spec requires identity confirmation) and record the confirmed mapping in a short comment or `src/config/instructors.ts` mapping module — do not silently assume order. Grid is two columns on desktop and stacked on mobile, matching the prototypes. Copy resolves through `src/i18n/sections/about-instructors.ts`.

**Files:** src/components/about/instructors/index.astro, src/components/about/instructors/InstructorCard.astro, src/components/about/instructors/InstructorPortrait.astro, src/config/instructors.ts, src/i18n/sections/about-instructors.ts

**Acceptance:**
- Portrait-to-instructor mapping is confirmed and documented; no image is bound by guesswork
- Portraits are square cover crops with no distortion, filter or hover transformation
- Two columns on desktop, stacked on mobile, with aligned name/role/bio hierarchy
- Alt text per portrait matches the spec and is resolved from the PageSpec

## [section:about-testimonials] Lead quote plus two secondary testimonials

- [ ] 5.5 [section:about-testimonials] Build `src/components/about/testimonials/` with `index.astro`, `LeadQuote.astro` and `TestimonialCard.astro`. Hierarchy: one full-width dominant lead quote in italic serif, followed by two secondary cards; on mobile the lead renders first, then the secondary cards stacked. Render the attribution as given and surface the `conceptNote` ("Concept content") as a visible, restrained fictional-content label so readers cannot mistake the quotes for real reviews. Keep quote typography large and calm, with generous line-height and no quotation-mark ornament beyond the designed treatment. Resolve copy through `src/i18n/sections/about-testimonials.ts`.

**Files:** src/components/about/testimonials/index.astro, src/components/about/testimonials/LeadQuote.astro, src/components/about/testimonials/TestimonialCard.astro, src/i18n/sections/about-testimonials.ts

**Acceptance:**
- Lead quote spans full width and visually dominates; two secondary cards follow on desktop and stack after it on mobile
- The fictional-content label is visible at every breakpoint and is not conveyed by color alone
- Quotes use italic serif with comfortable line-height and no em dash characters
- All quote text and attributions come from `page-spec.json`

## [section:pricing] Pricing cards with tablet carousel

- [ ] 6.1 [section:pricing] Build the pricing slice: `src/components/pricing/index.astro`, `PricingCard.astro`, `PricingPrice.astro` and an interactive island `PricingCarousel.tsx` (React, only where interaction requires it). Desktop shows three cards in spec order (small group, introductory trial, private) with the featured trial card in the middle carrying the badge and a restrained lift; tablet 768–1023px becomes a horizontal scroll-snap carousel with next-card peek, real 44x44 previous/next buttons with `aria-label`/`aria-controls`, boundary disabling, scroll and resize synchronization, and instant scroll under reduced motion; mobile below 768px stacks vertically centered while preserving the designed card width (no full-bleed stretch). Prices are bold Montserrat, never serif. Render the centered full-width concept-pricing disclaimer, and route every card CTA to the shared booking destination with `data-booking-cta`. Copy resolves through `src/i18n/sections/pricing.ts`.

**Files:** src/components/pricing/index.astro, src/components/pricing/PricingCard.astro, src/components/pricing/PricingPrice.astro, src/components/pricing/PricingCarousel.tsx, src/i18n/sections/pricing.ts, src/config/links.ts

**Acceptance:**
- Desktop renders three cards with the featured trial card centered and no featured lift at tablet width
- Carousel scrolls exactly one card per button press with visible adjacent-card peek, disables at boundaries, and never causes page-level horizontal overflow
- Carousel region is focusable and labelled; buttons are 44x44 with aria-labels; keyboard users can reach every card; reduced motion scrolls instantly
- Mobile preserves the designed card width instead of stretching to full width, and the disclaimer renders centered and full width
- Prices use bold Montserrat; all card CTAs share the booking destination and carry `data-booking-cta`

## [section:faq] Accessible FAQ accordion

- [ ] 7.1 [section:faq] Build `src/components/faq/` with `index.astro`, `FaqAccordion.tsx` (React island) and `FaqItem.astro`/item markup. Structure every item as a real `<button>` inside a heading with `aria-expanded`, `aria-controls`, and a labelled region for the answer; support Tab, Enter and Space; keep individual items independently toggleable per native disclosure behavior. Animate height and the plus/minus indicator subtly, honoring reduced motion. Include the eyebrow, heading, intro (with the studio email rendered as a mailto link using the spec value) and all seven items. Resolve copy through `src/i18n/sections/faq.ts`.

**Files:** src/components/faq/index.astro, src/components/faq/FaqAccordion.tsx, src/components/faq/FaqItem.astro, src/i18n/sections/faq.ts

**Acceptance:**
- Every trigger is a real button inside a heading with aria-expanded and aria-controls, and each panel is a labelled region
- Enter and Space toggle from the keyboard with a visible focus ring; Tab order follows the item order
- Expansion animates subtly and becomes instant under `prefers-reduced-motion: reduce`
- All seven questions and answers render from `page-spec.json`; the email is a working mailto link
- No answer is hidden from assistive technology while collapsed

## [section:visit-details] Visit information with inline map placeholder

- [ ] 8.1 [section:visit-details] Build `src/components/visit/` with `index.astro`, `VisitFacts.astro` and `VisitMap.astro`. Present hours, studio address (preserving the authored line break), email, Instagram and the intro in a calm, readable layout consistent with the prototypes; keep contact values as links where they are actionable (mailto, Instagram profile). Render `map.svg` as an inline SVG schematic directly on the page surface with no background panel, `role="img"` and a descriptive `aria-label` derived from the spec map alt, including the studio/street/placeholder labels from the spec. Resolve copy through `src/i18n/sections/visit-details.ts`.

**Files:** src/components/visit/index.astro, src/components/visit/VisitFacts.astro, src/components/visit/VisitMap.astro, src/i18n/sections/visit-details.ts

**Acceptance:**
- Hours, address, email and Instagram all render from `page-spec.json`, with the address line break preserved
- Map is inline SVG on the page surface, has role=img with a descriptive aria-label, and is not wrapped in a card or panel
- Email and Instagram render as actionable links with accessible names
- Layout stacks cleanly on mobile and holds two aligned columns on desktop without overlap
- No literal copy exists outside the PageSpec

## [section:footer] Four-column footer with contact and booking CTA

- [ ] 9.1 [section:footer] Build `src/components/footer/` with `index.astro`, `FooterNavColumn.astro`, `FooterContact.astro` and `FooterSocial.tsx` (React icons from `react-icons`). Four columns on wide desktop on the white raised surface: brand column with the logo mark at roughly 25% larger than the header baseline and the italic serif promise; Studio links; About Us links; Contact in the specified order — heading, social icons, contact links, booking CTA last. Links point to real in-page anchors where the target exists and are visually present but inert placeholders where destinations are unapproved (legal links). Render the copyright with the concept label. No extra disclaimer paragraph. Copy resolves through `src/i18n/sections/footer.ts`; the CTA uses the shared booking destination with `data-booking-cta`.

**Files:** src/components/footer/index.astro, src/components/footer/FooterNavColumn.astro, src/components/footer/FooterContact.astro, src/components/footer/FooterSocial.tsx, src/i18n/sections/footer.ts

**Acceptance:**
- Four columns on wide desktop collapse to a logical stacked order on tablet and mobile with no horizontal overflow
- Contact column renders heading, social icons, contact links and the booking CTA last; icons come from `react-icons` with accessible names
- Footer logo is visibly larger than the header mark and keeps intrinsic proportions
- Every footer nav item resolves to an existing anchor; legal links are rendered as non-navigating placeholders and are identifiable as unapproved
- All footer strings, including the copyright concept label, come from `page-spec.json`

## Assemble the home page and pass a conversion hierarchy review

- [ ] 10.1 [section:global] Compose `src/pages/index.astro` from the section components in PageSpec order (header, hero, about-introduction, about-classes, about-first-visit, about-instructors, about-testimonials, pricing, faq, visit-details, footer) with no page-specific layout logic leaking into sections. Verify every required selector from `acceptance.requiredSelectors` exists exactly once (`#hero`, `#about-*`, `#pricing`, `#faq`, `#visit-details`, `[data-booking-cta]`). Then run the conversion pass with `landing-page-conversion-audit` in mind: one primary action repeated consistently (book your first class) with secondary links clearly subordinate, the offer and price visible without scrolling past the hero, risk reversal (introductory trial) reachable within one screen of the hero CTA, and no competing primary CTA in the header, hero, pricing or footer. Fix only what the spec allows; if a required copy or link field is missing from `page-spec.json`, report it instead of inventing copy or schema fields.

**Files:** src/pages/index.astro, src/config/links.ts, src/components/header/index.astro, src/components/hero/index.astro, src/components/footer/index.astro

**Acceptance:**
- Page renders all eleven sections in spec order and every required selector is present exactly once
- A single primary CTA label and destination are reused across header, hero, mobile panel, pricing and footer; secondary actions stay visually subordinate
- The hero promise plus one primary CTA is visible in the first viewport at 390x844, and the introductory trial pricing is reachable without a blind scroll
- No section hardcodes copy, SEO, links or assets; anything missing from the PageSpec is reported rather than invented
- `npm run lint`, `npm run typecheck`, `npm run build` and `npm run check:imports` pass

## Localized 404, robots and sitemap

- [ ] 11.1 [section:global] Add `src/pages/404.astro` rendering the localized `notFound` copy for `en-US` with `noindex,follow`, no canonical and no hreflang alternates, plus a link back home. Add `src/pages/robots.txt.ts` (allow crawling, absolute sitemap URL from the PageSpec base URL) and `src/pages/sitemap.xml.ts` publishing the single indexable route with no locale alternates for this project. Keep the prerendered output consistent with the spec's `noindex,nofollow` posture for the main page without blocking the sitemap reference.

**Files:** src/pages/404.astro, src/pages/robots.txt.ts, src/pages/sitemap.xml.ts, tests/unit/routes.test.ts

**Acceptance:**
- 404 renders the PageSpec `notFound` copy and emits `noindex,follow` with no canonical or hreflang tags
- `/robots.txt` allows crawling and points to the absolute sitemap URL derived from the PageSpec base URL
- `/sitemap.xml` is valid XML containing only real indexable routes and no invented locale variants
- All three outputs are prerendered in the production build
- Unit tests assert the head directives for 404 and the sitemap URL shape

## Manifest, icons, OG image generation and security/cache policy

- [ ] 11.2 [section:global] Ship the asset and delivery layer. Add `favicon.ico`, `favicon.svg` (copy of the logo), `apple-touch-icon.png` (180x180), `icon-192.png`, `icon-512.png`, `site.webmanifest` (prerendered, metadata from the PageSpec) and `og.png` (1200x630), with `npm run generate:icons` and `npm run generate:og` scripts so branding changes regenerate them. Wire the manifest and icons into the layout head. Establish the security and caching configuration: `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, CSP from Astro `security.csp` with hashes (never `'unsafe-inline'` in `script-src`), HTML `no-cache`, hashed assets `public, max-age=31536000, immutable`, fonts `public, max-age=604800`.

**Files:** public/favicon.ico, public/favicon.svg, public/apple-touch-icon.png, public/icon-192.png, public/icon-512.png, public/og.png, src/pages/site.webmanifest.ts, scripts/generate-icons.mjs, scripts/generate-og.mjs, astro.config.mjs, public/_headers

**Acceptance:**
- All required icon, manifest and OG files exist with the specified dimensions; manifest metadata comes from the PageSpec and the manifest is prerendered
- `npm run generate:icons` and `npm run generate:og` regenerate the assets deterministically
- All five security headers are present on responses and CSP contains no `'unsafe-inline'` in `script-src`
- Cache policies match the spec per content type, and the site still renders correctly with CSP enforced
- `npm run build` passes with zero CSP violations reported in the browser console

## Unit and integration coverage for copy, SEO and interactions

- [ ] 12.1 [section:global] Add `tests/unit/` and `tests/integration/` coverage that derives every expectation from `page-spec.json` through `tests/utils/copy.ts` — never from literal strings. Cover: schema validation and copy resolution, the Sanity allowlist/resolver fallback, SEO head directives and JSON-LD shape, the carousel one-card-width math and boundary states, FAQ ARIA wiring, and header dropdown/mobile menu state transitions. Use shared helpers and keep assertions behavioral; if an assertion fails, fix the test or the implementation, never the UI.

**Files:** tests/utils/copy.ts, tests/utils/navigation.ts, tests/unit/copy.test.ts, tests/unit/seo.test.ts, tests/unit/sanity-resolver.test.ts, tests/integration/pricing-carousel.test.tsx, tests/integration/faq-accordion.test.tsx, tests/integration/header-menu.test.tsx

**Acceptance:**
- Every test reads expected strings from `page-spec.json` or `tests/utils/copy.ts`; no user-facing literal is duplicated in a spec file
- Carousel logic is tested for exact one-card scroll, boundary disabling and resize recalculation
- Accordion and menu tests assert aria-expanded, aria-controls and focus return behavior
- `npm run test:unit` and `npm run test:integration` pass with no skipped tests

## End-to-end behavior suite for / and /admin

- [ ] 12.2 [section:global] Write Playwright specs so every path in `acceptance.routes` is covered: `tests/project/home.spec.ts` and `tests/project/admin.spec.ts`. Use the shared `gotoPage` helper from `tests/utils/navigation.ts`. Cover the ten behaviors from the PageSpec: hero entrance and reduced-motion video fallback, header scroll shadow, About dropdown by mouse/keyboard/touch, mobile navigation open/close, anchor navigation clearing the sticky header, FAQ toggle, pricing carousel at 768–1023px, all booking CTAs resolving to the same destination, and class-card links reaching their pricing cards. Assert on visible state and accessibility attributes, not implementation details, and verify no horizontal overflow at mobile width.

**Files:** tests/project/home.spec.ts, tests/project/admin.spec.ts, tests/utils/navigation.ts, tests/utils/visual.ts, playwright.config.ts

**Acceptance:**
- Both `/` and `/admin` have passing e2e coverage, satisfying `acceptance.routes`
- Each of the ten PageSpec behaviors has an assertion, including reduced-motion video fallback and carousel boundaries
- All `[data-booking-cta]` instances resolve to the identical configured destination
- No test asserts a literal string copied from the spec; expectations resolve through `tests/utils/copy.ts`
- `npm run test:e2e` passes against the production preview build

## Visual regression baselines for every section

- [ ] 12.3 [section:global] Add one visual spec per section in `tests/project/visual/<section>.spec.ts` tagged `@visual`, covering desktop (1440x1000), tablet and mobile, plus a mobile open-menu capture that matches the menu reference. Navigate with the shared `gotoPage` helper and call `waitForVisualStability` before each screenshot. Capture against the production preview, never the Astro dev server, with the spec tolerance of 0.1. Compare each capture to its prototype at the corresponding viewport and correct spacing, type scale, line breaks and banding until they read as the same design; only update baselines when a UI change is intentional and reviewed.

**Files:** tests/project/visual/header.spec.ts, tests/project/visual/hero.spec.ts, tests/project/visual/about-introduction.spec.ts, tests/project/visual/about-classes.spec.ts, tests/project/visual/about-first-visit.spec.ts, tests/project/visual/about-instructors.spec.ts, tests/project/visual/about-testimonials.spec.ts, tests/project/visual/pricing.spec.ts, tests/project/visual/faq.spec.ts, tests/project/visual/visit-details.spec.ts, tests/project/visual/footer.spec.ts, tests/utils/visual.ts

**Acceptance:**
- Every section has a `@visual` spec capturing desktop, tablet and mobile, plus the open mobile menu state
- Screenshots run against the production preview with fonts settled and tolerance set to 0.1
- Captures are compared against the desktop, tablet, mobile and open-menu prototypes and discrepancies are resolved in styling, not by loosening thresholds
- No snapshot is updated without an intentional, reviewed UI change
- `npm run test:e2e` (including `@visual`) passes together with `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run test:integration` and `npm run check:imports`
