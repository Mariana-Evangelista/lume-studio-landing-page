import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { chromium } from "@playwright/test";
import fg from "fast-glob";
import { DesignManifestSchema, type DesignManifest } from "../../src/engine/schemas";
import { installEsbuildNameShim } from "../../src/engine/browser/name-shim";
import { startStaticServer } from "./static-server";

export type ManifestViewport = {
  name: string;
  width: number;
  height: number;
  deviceScaleFactor?: number;
  isMobile?: boolean;
};

export type ExtractDesignManifestOptions = {
  root?: string;
  entry?: string;
  pageId?: string;
  viewports?: ManifestViewport[];
  outputPath?: string;
  captureScreenshots?: boolean;
  screenshotDir?: string;
  baseUrl?: string;
};

export type ExtractDesignManifestResult = {
  manifest: DesignManifest;
  manifestPath?: string;
  screenshotDir?: string;
  pageUrl: string;
};

export const DEFAULT_VIEWPORTS: ManifestViewport[] = [
  { name: "desktop", width: 1440, height: 1024 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 375, height: 812, isMobile: true },
];

type ExtractedText = {
  text: string;
  tag: string;
  role: "heading" | "body" | "link" | "button" | "label" | "other";
  truncated: boolean;
  allowedTruncation: boolean;
  assignedFrom: "section" | "geometry" | "page";
};

type ExtractedSection = {
  id: string;
  selector: string;
  boundingBox: { x: number; y: number; width: number; height: number };
  tokens: Record<string, string>;
  aria: Record<string, string>;
  animations: DesignManifest["sections"][number]["animations"];
  interactions: DesignManifest["sections"][number]["interactions"];
  ctas: DesignManifest["sections"][number]["ctas"];
  copyKeys: string[];
  texts: ExtractedText[];
};

type ViewportExtraction = {
  viewport: string;
  sections: ExtractedSection[];
  globalTokens: Record<string, string>;
  pageTexts: ExtractedText[];
  notes: string[];
};

function normalizeViewports(viewports: ManifestViewport[] | undefined): ManifestViewport[] {
  return (viewports ?? DEFAULT_VIEWPORTS).map((viewport) => ({
    ...viewport,
    deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
    isMobile: viewport.isMobile ?? false,
  }));
}

async function hashPrototype(root: string): Promise<string> {
  const files = await fg(["**/*"], {
    cwd: root,
    dot: true,
    onlyFiles: true,
    ignore: ["screenshots/**", ".git/**", "node_modules/**"],
  });
  const hash = createHash("sha256");

  for (const file of files.sort()) {
    hash.update(file);
    hash.update(await readFile(join(root, file)));
  }

  return `sha256:${hash.digest("hex")}`;
}

async function settlePage(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 5_000)),
    ]);

    await Promise.race([
      Promise.all(
        document.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
      ),
      new Promise<void>((resolve) => window.setTimeout(resolve, 5_000)),
    ]);

    const images = Array.from(document.images);
    for (const image of images) {
      image.loading = "eager";
    }

    await Promise.all(
      images.map(
        (image) =>
          new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, 5_000);
            const finish = () => {
              window.clearTimeout(timer);
              void image
                .decode()
                .catch(() => undefined)
                .finally(resolve);
            };

            if (image.complete) {
              finish();
              return;
            }

            image.addEventListener("load", finish, { once: true });
            image.addEventListener("error", finish, { once: true });
          }),
      ),
    );
  });
}

async function extractViewport(
  page: import("@playwright/test").Page,
  viewport: string,
): Promise<ViewportExtraction> {
  await installEsbuildNameShim(page);
  await settlePage(page);

  return page.evaluate((viewportName) => {
    const selectorFor = (element: Element): string => {
      const testId = element.getAttribute("data-testid");
      if (testId) return `[data-testid="${testId.replace(/"/g, '\\"')}"]`;
      if (element.id) return `#${element.id}`;
      return element.tagName.toLowerCase();
    };

    const readInteractions = (element: Element): ExtractedSection["interactions"] => {
      const interactions: ExtractedSection["interactions"] = [];

      for (const node of Array.from(element.querySelectorAll("[data-behavior]"))) {
        const raw = node.getAttribute("data-behavior") ?? "";
        const fallback = {
          trigger: "click" as const,
          target: selectorFor(node),
          action: raw || "Interact with the element",
          expectedResult: raw || "The interaction has an observable result",
        };

        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          interactions.push({
            trigger: typeof parsed.trigger === "string" ? parsed.trigger : fallback.trigger,
            target: typeof parsed.target === "string" ? parsed.target : fallback.target,
            action: typeof parsed.action === "string" ? parsed.action : fallback.action,
            expectedResult:
              typeof parsed.expectedResult === "string"
                ? parsed.expectedResult
                : fallback.expectedResult,
            accessibilityAssertion:
              typeof parsed.accessibilityAssertion === "string"
                ? parsed.accessibilityAssertion
                : undefined,
          });
        } catch {
          interactions.push(fallback);
        }
      }

      return interactions;
    };

    const textBlockSelector =
      "h1,h2,h3,h4,h5,h6,p,li,a,button,label,figcaption,blockquote,td,th,dt,dd,summary,[data-text-block]";
    const skippedTextSelector = "script,style,noscript,template,svg";

    const normalizeText = (value: string): string =>
      value
        .replace(/\u00a0/g, " ")
        .replace(/[\u200b-\u200d\ufeff]/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const isHiddenElement = (element: Element | null): boolean => {
      let current = element;
      while (current) {
        if (current.hasAttribute("hidden")) return true;
        const style = window.getComputedStyle(current);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          style.visibility === "collapse" ||
          Number.parseFloat(style.opacity) === 0
        ) {
          return true;
        }
        current = current.parentElement;
      }
      return false;
    };

    const closestTextBlock = (node: Node): HTMLElement | null => {
      let element = node.parentElement;
      while (element && element !== document.documentElement) {
        if (element.matches(textBlockSelector)) return element as HTMLElement;
        if (element === document.body) break;
        element = element.parentElement;
      }

      element = node.parentElement;
      while (element && element !== document.body) {
        const display = window.getComputedStyle(element).display;
        if (display && !display.startsWith("inline") && display !== "contents") {
          return element;
        }
        element = element.parentElement;
      }

      return node.parentElement;
    };

    const visibleText = (element: Element): string => {
      const chunks: string[] = [];
      for (const child of Array.from(element.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) {
          chunks.push(child.nodeValue ?? "");
          continue;
        }
        if (!(child instanceof Element)) continue;
        if (
          child.matches(textBlockSelector) ||
          child.matches(skippedTextSelector) ||
          child.matches("[data-section]") ||
          isHiddenElement(child)
        ) {
          continue;
        }
        chunks.push(visibleText(child));
      }
      return normalizeText(chunks.join(" "));
    };

    const roleFor = (tag: string): ExtractedText["role"] => {
      if (/^h[1-6]$/.test(tag)) return "heading";
      if (tag === "a") return "link";
      if (tag === "button") return "button";
      if (tag === "label") return "label";
      if (
        ["p", "li", "td", "th", "dt", "dd", "blockquote", "figcaption", "summary"].includes(tag)
      ) {
        return "body";
      }
      return "other";
    };

    const isTruncated = (element: HTMLElement): boolean => {
      const style = window.getComputedStyle(element);
      const clips =
        style.overflowX === "hidden" ||
        style.overflowX === "clip" ||
        style.overflowY === "hidden" ||
        style.overflowY === "clip" ||
        style.textOverflow === "ellipsis";
      if (!clips) return false;
      return (
        element.scrollWidth > element.clientWidth + 1 ||
        element.scrollHeight > element.clientHeight + 1
      );
    };

    const allowsTruncation = (element: HTMLElement): boolean => {
      const marker = element.closest("[data-truncate-allowed]");
      return Boolean(marker && marker.getAttribute("data-truncate-allowed") !== "false");
    };

    const sectionEntries = Array.from(document.querySelectorAll("[data-section]")).map(
      (element) => ({
        id: element.getAttribute("data-section") ?? "",
        element,
      }),
    );

    const isCtaHidden = (element: Element): boolean => {
      let current: Element | null = element;
      while (current) {
        if (current.hasAttribute("hidden")) return true;
        const style = window.getComputedStyle(current);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          style.visibility === "collapse"
        ) {
          return true;
        }
        current = current.parentElement;
      }
      return false;
    };

    const ctaClassPattern = /(^|[\s_-])(book|cta|ask)(?=$|[\s_-])/i;
    const readCtas = (element: Element): ExtractedSection["ctas"] => {
      const ctas: ExtractedSection["ctas"] = [];

      for (const node of Array.from(element.querySelectorAll("a,button"))) {
        if (isCtaHidden(node)) continue;
        const className = node.getAttribute("class") ?? "";
        if (!node.hasAttribute("data-booking-request") && !ctaClassPattern.test(className)) {
          continue;
        }
        const text = normalizeText(node.textContent ?? "");
        if (text.length === 0) continue;
        const href = node.getAttribute("href") ?? "";
        ctas.push({
          text,
          href,
          kind: node.tagName.toLowerCase() === "button" ? "button" : "link",
        });
      }

      return ctas;
    };

    const assignSection = (element: HTMLElement): { sectionId: string | null; reason: string } => {
      if (element === document.body) {
        return { sectionId: null, reason: "page" };
      }

      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const entries = sectionEntries.map((entry) => ({
        id: entry.id,
        rect: entry.element.getBoundingClientRect(),
      }));

      const containing = entries
        .filter(
          ({ rect: sectionRect }) =>
            centerX >= sectionRect.left &&
            centerX <= sectionRect.right &&
            centerY >= sectionRect.top &&
            centerY <= sectionRect.bottom,
        )
        .sort(
          (left, right) =>
            left.rect.width * left.rect.height - right.rect.width * right.rect.height,
        )[0];
      if (containing) {
        return { sectionId: containing.id, reason: "containing the text center" };
      }

      let bestOverlap: { id: string; area: number } | undefined;
      for (const { id, rect: sectionRect } of entries) {
        const width = Math.max(
          0,
          Math.min(rect.right, sectionRect.right) - Math.max(rect.left, sectionRect.left),
        );
        const height = Math.max(
          0,
          Math.min(rect.bottom, sectionRect.bottom) - Math.max(rect.top, sectionRect.top),
        );
        const area = width * height;
        if (area > 0 && (!bestOverlap || area > bestOverlap.area)) {
          bestOverlap = { id, area };
        }
      }
      if (bestOverlap) {
        return { sectionId: bestOverlap.id, reason: "greatest overlap" };
      }

      let nearest: { id: string; distance: number } | undefined;
      for (const { id, rect: sectionRect } of entries) {
        const distance =
          centerY < sectionRect.top
            ? sectionRect.top - centerY
            : centerY > sectionRect.bottom
              ? centerY - sectionRect.bottom
              : 0;
        if (!nearest || distance < nearest.distance) {
          nearest = { id, distance };
        }
      }
      if (nearest) {
        return { sectionId: nearest.id, reason: "nearest section" };
      }

      return { sectionId: null, reason: "page" };
    };

    const textsBySection = new Map<string, ExtractedText[]>();
    const seenBySection = new Map<string, Set<string>>();
    const pageTexts: ExtractedText[] = [];
    const seenPageTexts = new Set<string>();
    const textNotes: string[] = [];
    const processedBlocks = new Set<HTMLElement>();

    const addSectionText = (sectionId: string, entry: ExtractedText): void => {
      const key = `${entry.tag}\u0000${entry.text}`;
      const seen = seenBySection.get(sectionId) ?? new Set<string>();
      if (seen.has(key)) return;
      seen.add(key);
      seenBySection.set(sectionId, seen);
      const list = textsBySection.get(sectionId) ?? [];
      list.push(entry);
      textsBySection.set(sectionId, list);
    };

    const addPageText = (entry: ExtractedText): void => {
      const key = `${entry.tag}\u0000${entry.text}`;
      if (seenPageTexts.has(key)) return;
      seenPageTexts.add(key);
      pageTexts.push(entry);
    };

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();
    while (textNode) {
      const value = textNode.nodeValue ?? "";
      const parent = textNode.parentElement;
      if (
        value.trim() &&
        parent &&
        !parent.closest(skippedTextSelector) &&
        !isHiddenElement(parent)
      ) {
        const block = closestTextBlock(textNode);
        if (block && !processedBlocks.has(block) && !isHiddenElement(block)) {
          processedBlocks.add(block);
          const text = visibleText(block);
          if (text) {
            const tag = block.tagName.toLowerCase();
            const entry: ExtractedText = {
              text,
              tag,
              role: roleFor(tag),
              truncated: isTruncated(block),
              allowedTruncation: allowsTruncation(block),
              assignedFrom: "section",
            };
            const ownSection = block.closest("[data-section]");
            if (ownSection) {
              addSectionText(ownSection.getAttribute("data-section") ?? "", entry);
            } else {
              const assignment = assignSection(block);
              if (assignment.sectionId) {
                entry.assignedFrom = "geometry";
                addSectionText(assignment.sectionId, entry);
                if (textNotes.length < 20) {
                  textNotes.push(
                    `Text "${text}" outside [data-section] was assigned to "${assignment.sectionId}" (${assignment.reason}).`,
                  );
                }
              } else {
                entry.assignedFrom = "page";
                addPageText(entry);
                if (textNotes.length < 20) {
                  textNotes.push(`Text "${text}" outside [data-section] was kept at page scope.`);
                }
              }
            }
          }
        }
      }
      textNode = walker.nextNode();
    }

    const tokenProperties = [
      "display",
      "position",
      "background-color",
      "color",
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "padding",
      "margin",
      "gap",
      "grid-template-columns",
      "flex-direction",
      "border-radius",
      "box-shadow",
    ];

    const sections = sectionEntries.map(({ element, id }) => {
      const selector = `[data-section="${id.replace(/"/g, '\\"')}"]`;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const tokens = Object.fromEntries(
        tokenProperties.map((property) => [property, style.getPropertyValue(property)]),
      );

      const keyframesByName = new Map<string, Array<Record<string, string>>>();
      const readKeyframes = (rules: CSSRuleList): void => {
        for (const rule of Array.from(rules)) {
          if (rule instanceof CSSKeyframesRule) {
            keyframesByName.set(
              rule.name,
              Array.from(rule.cssRules).map((frame) => {
                const keyframe = frame as CSSKeyframeRule;
                return {
                  offset: keyframe.keyText,
                  style: keyframe.style.cssText,
                };
              }),
            );
            continue;
          }
          const grouping = rule as CSSGroupingRule;
          if (grouping.cssRules) readKeyframes(grouping.cssRules);
        }
      };
      let hasReducedMotion = false;
      const readReducedMotion = (rules: CSSRuleList): void => {
        for (const rule of Array.from(rules)) {
          if (rule instanceof CSSMediaRule && /prefers-reduced-motion/i.test(rule.conditionText)) {
            hasReducedMotion = true;
          }
          const grouping = rule as CSSGroupingRule;
          if (grouping.cssRules) readReducedMotion(grouping.cssRules);
        }
      };
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          readKeyframes(sheet.cssRules);
          readReducedMotion(sheet.cssRules);
        } catch {
          continue;
        }
      }

      const motion = new Map<string, DesignManifest["sections"][number]["animations"][number]>();
      const parseDuration = (value: string): number => {
        const trimmed = value.trim();
        if (!trimmed) return 0;
        return trimmed.endsWith("ms")
          ? Number.parseFloat(trimmed)
          : Number.parseFloat(trimmed) * 1000;
      };
      const splitCssList = (value: string): string[] => {
        const parts: string[] = [];
        let depth = 0;
        let start = 0;
        for (let index = 0; index < value.length; index += 1) {
          const character = value[index];
          if (character === "(") depth += 1;
          else if (character === ")") depth = Math.max(0, depth - 1);
          else if (character === "," && depth === 0) {
            parts.push(value.slice(start, index));
            start = index + 1;
          }
        }
        parts.push(value.slice(start));
        return parts.map((part) => part.trim());
      };
      const addMotion = (
        animation: DesignManifest["sections"][number]["animations"][number],
      ): void => {
        const key = `${animation.kind ?? "keyframes"}:${animation.selector ?? animation.target}:${animation.name}`;
        if (!motion.has(key)) motion.set(key, animation);
      };
      const readComputedMotion = (node: Element, baseSelector: string): void => {
        const computed = getComputedStyle(node);
        const nodeNames = splitCssList(computed.animationName).filter(
          (value) => value && value !== "none",
        );
        const nodeDurations = splitCssList(computed.animationDuration);
        const nodeDelays = splitCssList(computed.animationDelay);
        const nodeEasings = splitCssList(computed.animationTimingFunction);

        nodeNames.forEach((name, index) => {
          addMotion({
            name,
            target: baseSelector,
            kind: "keyframes",
            trigger: "load",
            selector: baseSelector,
            durationMs: parseDuration(nodeDurations[index % nodeDurations.length] ?? ""),
            delayMs: parseDuration(nodeDelays[index % nodeDelays.length] ?? ""),
            easing: nodeEasings[index % nodeEasings.length]?.trim(),
            reducedMotion: hasReducedMotion,
            keyframes: keyframesByName.get(name) ?? [],
          });
        });
      };

      readComputedMotion(element, selector);
      for (const node of Array.from(element.querySelectorAll("*"))) {
        const marker = node.hasAttribute("data-reveal")
          ? "data-reveal"
          : node.hasAttribute("data-drift")
            ? "data-drift"
            : undefined;
        const nodeSelector = marker
          ? `${selector} [${marker}]`
          : `${selector} ${node.tagName.toLowerCase()}`;

        if (marker) {
          const computed = getComputedStyle(node);
          addMotion({
            name: marker === "data-reveal" ? "reveal" : "drift",
            target: nodeSelector,
            kind: marker === "data-reveal" ? "reveal" : "drift",
            trigger: "visible",
            selector: nodeSelector,
            durationMs: parseDuration(computed.transitionDuration),
            delayMs: parseDuration(computed.transitionDelay),
            easing: computed.transitionTimingFunction,
            reducedMotion: hasReducedMotion,
            initial: marker === "data-reveal" ? { opacity: "0" } : { transform: "scale(1.04)" },
            final: marker === "data-reveal" ? { opacity: "1" } : { transform: "scale(1)" },
            keyframes: [],
          });
        }

        readComputedMotion(node, nodeSelector);
      }

      const animations = Array.from(motion.values());

      const aria: Record<string, string> = {};
      for (const attribute of ["role", "aria-label", "aria-labelledby", "aria-describedby"]) {
        const value = element.getAttribute(attribute);
        if (value) aria[attribute] = value;
      }

      const copyKeys = Array.from(
        new Set(
          Array.from(element.querySelectorAll("[data-copy]"))
            .map((node) => node.getAttribute("data-copy") ?? "")
            .filter(Boolean),
        ),
      );

      return {
        id,
        selector,
        boundingBox: {
          x: Math.max(0, Math.round(rect.x + window.scrollX)),
          y: Math.max(0, Math.round(rect.y + window.scrollY)),
          width: Math.max(1, Math.round(rect.width)),
          height: Math.max(1, Math.round(rect.height)),
        },
        tokens,
        aria,
        animations,
        interactions: readInteractions(element),
        ctas: readCtas(element),
        copyKeys,
        texts: textsBySection.get(id) ?? [],
      };
    });

    const rootStyle = getComputedStyle(document.documentElement);
    const bodyStyle = getComputedStyle(document.body);
    const globalTokens: Record<string, string> = {};
    for (const property of ["color", "background-color", "font-family", "font-size"]) {
      globalTokens[`root.${property}`] = rootStyle.getPropertyValue(property);
      globalTokens[`body.${property}`] = bodyStyle.getPropertyValue(property);
    }
    for (let index = 0; index < rootStyle.length; index += 1) {
      const property = rootStyle[index];
      if (property?.startsWith("--")) {
        const value = rootStyle.getPropertyValue(property).trim();
        if (value) globalTokens[property] = value;
      }
    }

    return { viewport: viewportName, sections, globalTokens, pageTexts, notes: textNotes };
  }, viewport);
}

function mergeSections(extractions: ViewportExtraction[]): DesignManifest["sections"] {
  const sections = new Map<string, DesignManifest["sections"][number]>();

  for (const extraction of extractions) {
    for (const section of extraction.sections) {
      const existing = sections.get(section.id) ?? {
        id: section.id,
        selector: section.selector,
        boundingBoxes: {},
        tokens: {},
        aria: {},
        animations: [],
        interactions: [],
        ctas: [],
        screenshots: {},
        copyKeys: [],
        texts: {},
      };

      existing.boundingBoxes[extraction.viewport] = section.boundingBox;
      if (Object.keys(existing.tokens).length === 0) existing.tokens = section.tokens;
      if (Object.keys(existing.aria).length === 0) existing.aria = section.aria;
      if (existing.animations.length === 0) {
        existing.animations = section.animations;
      } else {
        const seen = new Set(
          existing.animations.map(
            (animation) =>
              `${animation.kind ?? "keyframes"}:${animation.selector ?? animation.target}:${animation.name}`,
          ),
        );
        for (const animation of section.animations) {
          const key = `${animation.kind ?? "keyframes"}:${animation.selector ?? animation.target}:${animation.name}`;
          if (seen.has(key)) continue;
          existing.animations.push(animation);
          seen.add(key);
        }
      }
      if (existing.interactions.length === 0) existing.interactions = section.interactions;
      if (section.ctas.length > existing.ctas.length) {
        existing.ctas = section.ctas;
      }
      existing.texts[extraction.viewport] = section.texts;
      for (const key of section.copyKeys) {
        if (!existing.copyKeys.includes(key)) existing.copyKeys.push(key);
      }

      sections.set(section.id, existing);
    }
  }

  return Array.from(sections.values());
}

export async function extractDesignManifest(
  options: ExtractDesignManifestOptions = {},
): Promise<ExtractDesignManifestResult> {
  const root = resolve(options.root ?? "prototype");
  const entry = options.entry ?? "index.html";
  const pageId = options.pageId ?? "index";
  const viewports = normalizeViewports(options.viewports);
  const captureScreenshots = options.captureScreenshots ?? false;
  const screenshotDir = options.screenshotDir
    ? resolve(options.screenshotDir)
    : join(root, "screenshots");

  const server = options.baseUrl ? undefined : await startStaticServer({ root });
  const baseUrl = options.baseUrl ?? server?.url;
  if (!baseUrl) throw new Error("A base URL or static server is required");

  const pageUrl = new URL(entry, `${baseUrl}/`).toString();
  const browser = await chromium.launch({ headless: true });

  try {
    const extractions: ViewportExtraction[] = [];

    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.deviceScaleFactor,
        isMobile: viewport.isMobile,
      });
      const page = await context.newPage();

      try {
        await page.goto(pageUrl, { waitUntil: "networkidle" });
        const extraction = await extractViewport(page, viewport.name);
        extractions.push(extraction);

        if (captureScreenshots) {
          await mkdir(screenshotDir, { recursive: true });
          await page.addStyleTag({
            content:
              "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;}",
          });
          await settlePage(page);

          const fullPagePath = join(screenshotDir, `${pageId}--${viewport.name}.png`);
          await page.screenshot({ path: fullPagePath, fullPage: true });

          for (const section of extraction.sections) {
            const sectionPath = join(
              screenshotDir,
              `${pageId}--${viewport.name}--${section.id}.png`,
            );
            await page.locator(section.selector).screenshot({ path: sectionPath });
          }
        }
      } finally {
        await context.close();
      }
    }

    const sections = mergeSections(extractions);
    if (sections.length === 0) {
      throw new Error(`No sections found in ${pageUrl}. Add [data-section] attributes.`);
    }

    const pageTexts = Object.fromEntries(
      extractions.map((extraction) => [extraction.viewport, extraction.pageTexts]),
    );
    const notes = [
      ...new Set(
        extractions.flatMap((extraction) =>
          extraction.notes.map((note) => `${extraction.viewport}: ${note}`),
        ),
      ),
    ];

    if (captureScreenshots) {
      for (const section of sections) {
        for (const viewport of viewports) {
          section.screenshots[viewport.name] = relative(
            root,
            join(screenshotDir, `${pageId}--${viewport.name}--${section.id}.png`),
          ).replaceAll("\\", "/");
        }
      }
    }

    const manifest = DesignManifestSchema.parse({
      version: 1,
      generatedAt: new Date().toISOString(),
      prototypeHash: await hashPrototype(root),
      viewports,
      sections,
      globalTokens: extractions[0]?.globalTokens ?? {},
      notes,
      pageTexts,
    });

    if (options.outputPath) {
      const outputPath = resolve(options.outputPath);
      await mkdir(dirname(outputPath), { recursive: true });
      await writeFile(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    }

    return {
      manifest,
      manifestPath: options.outputPath ? resolve(options.outputPath) : undefined,
      screenshotDir: captureScreenshots ? screenshotDir : undefined,
      pageUrl,
    };
  } finally {
    await browser.close();
    await server?.close();
  }
}
