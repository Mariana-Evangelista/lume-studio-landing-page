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

type ExtractedSection = {
  id: string;
  selector: string;
  boundingBox: { x: number; y: number; width: number; height: number };
  tokens: Record<string, string>;
  aria: Record<string, string>;
  animations: DesignManifest["sections"][number]["animations"];
  interactions: DesignManifest["sections"][number]["interactions"];
  copyKeys: string[];
};

type ViewportExtraction = {
  viewport: string;
  sections: ExtractedSection[];
  globalTokens: Record<string, string>;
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

async function extractViewport(
  page: import("@playwright/test").Page,
  viewport: string,
): Promise<ViewportExtraction> {
  await installEsbuildNameShim(page);

  await page.evaluate(async () => {
    await document.fonts.ready;
    return true;
  });

  return page.evaluate((viewportName) => {
    const parseTime = (value: string): number | undefined => {
      const trimmed = value.trim();
      if (trimmed.endsWith("ms")) return Number.parseFloat(trimmed);
      if (trimmed.endsWith("s")) return Number.parseFloat(trimmed) * 1000;
      return undefined;
    };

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

    const sections = Array.from(document.querySelectorAll("[data-section]")).map((element) => {
      const id = element.getAttribute("data-section") ?? "";
      const selector = `[data-section="${id.replace(/"/g, '\\"')}"]`;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const tokens = Object.fromEntries(
        tokenProperties.map((property) => [property, style.getPropertyValue(property)]),
      );

      const names = style.animationName
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value && value !== "none");
      const durations = style.animationDuration.split(",");
      const delays = style.animationDelay.split(",");
      const easings = style.animationTimingFunction.split(",");

      const animations = names.map((name, index) => ({
        name,
        target: selector,
        durationMs: parseTime(durations[index % durations.length] ?? ""),
        delayMs: parseTime(delays[index % delays.length] ?? ""),
        easing: easings[index % easings.length]?.trim(),
        keyframes: [],
      }));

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
        copyKeys,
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

    return { viewport: viewportName, sections, globalTokens };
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
        screenshots: {},
        copyKeys: [],
      };

      existing.boundingBoxes[extraction.viewport] = section.boundingBox;
      if (Object.keys(existing.tokens).length === 0) existing.tokens = section.tokens;
      if (Object.keys(existing.aria).length === 0) existing.aria = section.aria;
      if (existing.animations.length === 0) existing.animations = section.animations;
      if (existing.interactions.length === 0) existing.interactions = section.interactions;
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
          await page.evaluate(async () => {
            await document.fonts.ready;
            return true;
          });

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
      notes: [],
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
