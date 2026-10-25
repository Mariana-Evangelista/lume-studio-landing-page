# Tasks for add-acme-saas-landing

## hero-section — Build the hero section

Create the landing page shell and hero section using the PageSpec copy, hero image, brand colors, and Inter typography. Use Astro for static content and Tailwind utility classes for responsive layout.

**Files:** src/pages/index.astro, src/components/sections/Hero.astro, src/styles/global.css

**Acceptance:**
- Hero displays the headline 'Build faster' and subheadline '...'
- Hero image uses assets/images/hero.png with alt text 'Product dashboard'
- Brand primary color #2563eb and surface color #ffffff are applied via Tailwind-compatible tokens
- Inter is used as the sans-serif font
- Hero layout is responsive at mobile and desktop widths
- No forbidden libraries such as jQuery are used

## mobile-menu — Add accessible mobile menu behavior

Implement the mobile menu interaction as a React island so clicking the menu button toggles menu visibility and updates aria-expanded correctly.

**Files:** src/components/MobileMenu.tsx, src/components/sections/Hero.astro, src/pages/index.astro

**Acceptance:**
- Clicking [data-testid='menu-button'] opens the mobile menu
- The menu becomes visible when opened
- The menu button has aria-expanded='true' when open and aria-expanded='false' when closed
- The menu can be closed again from the same control
- The interaction is keyboard accessible

## seo-metadata — Add SEO metadata and route

Add the PageSpec SEO title, description, and robots directive to the root route through a shared Astro layout.

**Files:** src/layouts/Layout.astro, src/pages/index.astro

**Acceptance:**
- The / route renders successfully
- Page title is 'ACME — Build faster'
- Meta description is 'The platform for teams that want to deliver faster.'
- Robots meta tag is 'index,follow'
- Language is set to 'en'
