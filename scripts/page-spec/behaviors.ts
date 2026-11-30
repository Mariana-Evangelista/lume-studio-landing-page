import type { Behavior } from "../../src/engine/schemas";
import type { PrototypePageSource } from "./inputs";

type BehaviorRecipe = {
  signal: RegExp;
  behavior: Behavior;
  scope?: "page" | "section";
};

const RECIPES: BehaviorRecipe[] = [
  {
    signal: /data-faq-btn/,
    behavior: {
      id: "faq-accordion",
      trigger: "click",
      target: "[data-faq-btn]",
      action: "toggle-faq-panel",
      expectedResult:
        'The clicked answer expands, its button reports aria-expanded="true", and the other answers collapse.',
      accessibilityAssertion:
        "aria-expanded reflects the panel state and aria-controls points at the answer panel id.",
    },
  },
  {
    signal: /data-drop-toggle/,
    behavior: {
      id: "about-dropdown",
      trigger: "click",
      target: "[data-drop-toggle]",
      action: "toggle-about-panel",
      expectedResult:
        'The About Us dropdown panel opens and the toggle reports aria-expanded="true".',
      accessibilityAssertion: "The toggle exposes aria-expanded and aria-controls for its panel.",
    },
  },
  {
    signal: /data-menu-btn/,
    behavior: {
      id: "mobile-menu",
      trigger: "click",
      target: "[data-menu-btn]",
      action: "toggle-mobile-menu",
      expectedResult:
        "The mobile navigation panel opens or closes and the button reports the matching aria-expanded state.",
      accessibilityAssertion:
        "The menu button exposes aria-expanded and aria-controls for the mobile panel.",
    },
  },
  {
    signal: /data-video-ctrl/,
    behavior: {
      id: "hero-video-playback",
      trigger: "click",
      target: "[data-video-ctrl]",
      action: "toggle-hero-video-playback",
      expectedResult:
        "The background film pauses or resumes and the control label reflects the new playback state.",
      accessibilityAssertion:
        "The playback control is a focusable button with an accessible name that reports the current state.",
    },
  },
  {
    signal: /data-hero-video/,
    behavior: {
      id: "hero-video-posture",
      trigger: "load",
      target: "[data-hero-video]",
      action: "defer-hero-video-loading",
      expectedResult:
        "The poster image paints first and the background film loads without blocking first paint or layout.",
      accessibilityAssertion: "The decorative film stays aria-hidden and never traps focus.",
    },
  },
  {
    signal: /data-reveal/,
    scope: "section",
    behavior: {
      id: "section-scroll-reveal",
      trigger: "visible",
      target: "[data-reveal]",
      action: "reveal-on-scroll",
      expectedResult:
        "Each marked block fades and translates into place once when it enters the viewport, with peers staggered.",
      accessibilityAssertion:
        "Content is visible immediately under prefers-reduced-motion and when JavaScript is unavailable.",
    },
  },
  {
    signal: /data-drift/,
    scope: "section",
    behavior: {
      id: "image-drift",
      trigger: "visible",
      target: "[data-drift]",
      action: "drift-image-on-scroll",
      expectedResult:
        "Each marked image settles into place with a short scale and opacity transition when it becomes visible.",
      accessibilityAssertion:
        "The image stays visible and static under prefers-reduced-motion and when JavaScript is unavailable.",
    },
  },
];

function slug(value: string): string {
  return value
    .replace(/^https?:\/\//, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

function rulesBehaviors(rules: string): Behavior[] {
  const urls = new Set<string>();

  for (const line of rules.split(/\r?\n/)) {
    const url = line.match(/https?:\/\/[^\s,)]+/)?.[0]?.replace(/[.;:!?]+$/, "");
    if (url) urls.add(url);
  }

  return [...urls].map((url) => ({
    id: `external-link-${slug(url)}`,
    trigger: "click",
    target: `a[href="${url}"]`,
    action: "open-external-link-in-new-tab",
    expectedResult: "The link opens in a new tab and the current page stays loaded.",
    accessibilityAssertion:
      "The link exposes an accessible name and announces that it opens in a new tab.",
  }));
}

function sectionChunks(html: string): Array<{ id: string; html: string }> {
  const matches = [...html.matchAll(/data-section\s*=\s*["']([^"']+)["']/g)];
  return matches.map((match, index) => ({
    id: match[1] ?? "",
    html: html.slice(match.index, matches[index + 1]?.index ?? html.length),
  }));
}

function scopeBehavior(behavior: Behavior, sectionId: string): Behavior {
  return {
    ...behavior,
    id: `${behavior.id}-${sectionId}`,
    target: `[data-section="${sectionId}"] ${behavior.target}`,
  };
}

export function applyBehaviorRecipes(
  existing: readonly Behavior[],
  pages: readonly PrototypePageSource[],
  rules = "",
): Behavior[] {
  const html = pages.map((page) => page.html).join("\n");
  const sections = sectionChunks(html);
  const deterministic = [...rulesBehaviors(rules)];

  for (const recipe of RECIPES) {
    if (recipe.scope === "section") {
      const matched = sections.filter((section) => recipe.signal.test(section.html));
      if (matched.length === 0) {
        if (recipe.signal.test(html)) deterministic.push({ ...recipe.behavior });
        continue;
      }
      for (const section of matched) {
        deterministic.push(scopeBehavior(recipe.behavior, section.id));
      }
      continue;
    }

    if (recipe.signal.test(html)) deterministic.push({ ...recipe.behavior });
  }

  const targets = new Set(deterministic.map((behavior) => behavior.target));

  return [...deterministic, ...existing.filter((behavior) => !targets.has(behavior.target))];
}
