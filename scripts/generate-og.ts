import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { chromium } from "@playwright/test";

import pageSpec from "../page-spec.json";

interface SpecSection {
  id: string;
  copy?: Record<string, Record<string, unknown>>;
}

const OUTPUT_PATH = resolve("public/og.png");
const WIDTH = 1200;
const HEIGHT = 630;

const staticFiles = new Map<string, string>([
  ["/logo.svg", resolve("src/assets/shared/logo.svg")],
  ["/underline.webp", resolve("src/assets/shared/underline.webp")],
  ["/fonts/bbh-bartle-400.woff2", resolve("public/fonts/bbh-bartle-400.woff2")],
  ["/fonts/josefin-sans.woff2", resolve("public/fonts/josefin-sans.woff2")],
  ["/fonts/roboto-mono.woff2", resolve("public/fonts/roboto-mono.woff2")],
]);

const contentTypes: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const hero = (pageSpec.content.sections as unknown as SpecSection[]).find(
  (section) => section.id === "hero",
);

const asText = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const name = asText(hero?.copy?.en?.name) ?? pageSpec.project.name;
const role = asText(hero?.copy?.en?.role) ?? "";
const domain = new URL(
  pageSpec.project.baseUrl ?? pageSpec.seo.canonical,
).hostname;

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: "BBH Bartle";
        src: url("/fonts/bbh-bartle-400.woff2") format("woff2");
      }
      @font-face {
        font-family: "Josefin Sans";
        src: url("/fonts/josefin-sans.woff2") format("woff2");
        font-weight: 300 700;
      }
      @font-face {
        font-family: "Roboto Mono";
        src: url("/fonts/roboto-mono.woff2") format("woff2");
        font-weight: 400 500;
      }
      * { box-sizing: border-box; }
      html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; }
      body {
        background: #011526;
        color: #dfeff8;
        font-family: "Josefin Sans", sans-serif;
      }
      .card {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        width: ${WIDTH}px;
        height: ${HEIGHT}px;
        padding: 72px 80px;
        overflow: hidden;
      }
      .logo { width: 84px; height: 84px; }
      .name {
        margin: 0;
        font-family: "BBH Bartle", sans-serif;
        font-size: 72px;
        line-height: 1;
        color: #cc9c33;
      }
      .role {
        margin: 22px 0 0;
        font-size: 34px;
        line-height: 1.15;
        color: #dfeff8;
      }
      .underline { width: 420px; margin-top: 18px; opacity: 0.9; }
      .domain {
        align-self: flex-end;
        margin: 0;
        font-family: "Roboto Mono", monospace;
        font-size: 22px;
        letter-spacing: 0.02em;
        color: #28a2ad;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <img class="logo" src="/logo.svg" alt="" />
      <div>
        <h1 class="name">${name}</h1>
        <p class="role">${role}</p>
        <img class="underline" src="/underline.webp" alt="" />
      </div>
      <p class="domain">${domain}</p>
    </div>
  </body>
</html>`;

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname;

  if (pathname === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(html);
    return;
  }

  const file = staticFiles.get(pathname);

  if (!file) {
    response.writeHead(404);
    response.end();
    return;
  }

  const body = await readFile(file);
  response.writeHead(200, {
    "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream",
  });
  response.end(body);
});

await new Promise<void>((resolveListen) => {
  server.listen(0, "127.0.0.1", resolveListen);
});

const address = server.address();
const port = typeof address === "object" && address ? address.port : 0;

const browser = await chromium.launch();

try {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() =>
    Promise.all(
      Array.from(document.images).map((image) =>
        image.decode().catch(() => undefined),
      ),
    ),
  );
  await page.screenshot({ path: OUTPUT_PATH, type: "png" });
} finally {
  await browser.close();
  server.close();
}

console.warn(`✅ Open Graph image generated at: ${OUTPUT_PATH}`);