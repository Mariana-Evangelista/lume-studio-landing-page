import { describe, expect, it } from "vitest";
import type { Behavior } from "../../../../src/engine/schemas";
import { applyBehaviorRecipes } from "../../../../scripts/page-spec/behaviors";

const CTA: Behavior = {
  id: "booking-cta-new-tab",
  trigger: "click",
  target: 'a[href="https://tally.so/r/1WVXyO"]',
  action: "open-booking-form-in-new-tab",
  expectedResult: "The booking form opens in a new tab.",
};

const GENERATED_MENU: Behavior = {
  id: "generated-menu",
  trigger: "click",
  target: "[data-menu-btn]",
  action: "toggle-menu",
  expectedResult: "The menu opens.",
};

describe("applyBehaviorRecipes", () => {
  it("replaces known prototype signals with deterministic behavior definitions", () => {
    const result = applyBehaviorRecipes(
      [CTA],
      [
        {
          path: "index.html",
          html: [
            "<button data-menu-btn></button>",
            "<button data-drop-toggle></button>",
            "<button data-faq-btn></button>",
            "<button data-video-ctrl></button>",
            "<video data-hero-video></video>",
          ].join("\n"),
        },
      ],
    );

    expect(result.map((behavior) => behavior.id)).toEqual([
      "faq-accordion",
      "about-dropdown",
      "mobile-menu",
      "hero-video-playback",
      "hero-video-posture",
      "booking-cta-new-tab",
    ]);
  });

  it("does not duplicate a generated behavior for a known target", () => {
    const result = applyBehaviorRecipes(
      [GENERATED_MENU],
      [{ path: "index.html", html: "<button data-menu-btn></button>" }],
    );

    expect(result.filter((behavior) => behavior.target === "[data-menu-btn]")).toHaveLength(1);
    expect(result[0]?.id).toBe("mobile-menu");
  });

  it("keeps generated behaviors when the prototype has no known signal", () => {
    expect(applyBehaviorRecipes([CTA], [{ path: "index.html", html: "<main></main>" }])).toEqual([
      CTA,
    ]);
  });

  it("derives a new-tab behavior from a rules URL", () => {
    const result = applyBehaviorRecipes(
      [CTA],
      [],
      "- CTA leads to https://tally.so/r/1WVXyO in a new tab",
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "external-link-tally-so-r-1wvxyo",
      target: 'a[href="https://tally.so/r/1WVXyO"]',
      action: "open-external-link-in-new-tab",
    });
  });

  it("scopes reveal and drift behaviors to their prototype section", () => {
    const result = applyBehaviorRecipes(
      [],
      [
        {
          path: "index.html",
          html: [
            '<section data-section="hero"><h1 data-reveal>Hero</h1></section>',
            '<section data-section="gallery"><img data-drift></section>',
          ].join("\n"),
        },
      ],
    );

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: "section-scroll-reveal-hero",
      target: '[data-section="hero"] [data-reveal]',
    });
    expect(result[1]).toMatchObject({
      id: "image-drift-gallery",
      target: '[data-section="gallery"] [data-drift]',
    });
  });
});
