import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { checkBrandAssets } from "../../../../scripts/check-brand-assets";
import {
  generateIcons,
  resolveIconSource,
  svgBackgroundColor,
} from "../../../../scripts/generate-icons";

const FAVICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
  '<rect width="100" height="100" fill="#F2E6D8"/>',
  '<circle cx="50" cy="50" r="28" fill="#593E2E"/>',
  "</svg>",
].join("");

const workspaces: string[] = [];

afterEach(async () => {
  await Promise.all(
    workspaces.splice(0).map((workspace) => rm(workspace, { recursive: true, force: true })),
  );
});

async function workspace(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "generate-icons-"));
  workspaces.push(directory);
  return directory;
}

async function pixel(path: string, left: number, top: number): Promise<number[]> {
  const { data } = await sharp(path)
    .ensureAlpha()
    .extract({ left, top, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, data[3] ?? 0];
}

describe("generate icons", () => {
  it("reuses a full-bleed favicon background instead of the site theme color", () => {
    expect(svgBackgroundColor(FAVICON)).toBe("#F2E6D8");
    expect(
      svgBackgroundColor(
        '<svg viewBox="0 0 100 100"><path fill="#000" d="M0 0h100v100H0z"/></svg>',
      ),
    ).toBeUndefined();
  });

  it("keeps the favicon colors untouched", async () => {
    const directory = await workspace();
    const sourcePath = join(directory, "favicon.svg");
    await writeFile(sourcePath, FAVICON, "utf8");

    const source = await resolveIconSource(sourcePath);
    const generated = await generateIcons({ sourcePath, outputDir: directory });

    expect(generated.background).toBe("#F2E6D8");
    expect(generated.svg.equals(Buffer.from(FAVICON))).toBe(true);
    expect(source.svg.equals(Buffer.from(FAVICON))).toBe(true);

    const original = await pixel(join(directory, "icon-512.png"), 10, 10);
    const center = await pixel(join(directory, "icon-512.png"), 256, 256);

    expect(original).toEqual([242, 230, 216, 255]);
    expect(center).toEqual([89, 62, 46, 255]);
  });

  it("fails the brand check when an icon invents a background", async () => {
    const directory = await workspace();
    await writeFile(join(directory, "favicon.svg"), FAVICON, "utf8");
    await writeFile(join(directory, "favicon.ico"), Buffer.from([0]));
    await sharp({
      create: { width: 1200, height: 630, channels: 4, background: "#ffffff" },
    })
      .png()
      .toFile(join(directory, "og.png"));
    await generateIcons({ sourcePath: join(directory, "favicon.svg"), outputDir: directory });

    expect(await checkBrandAssets({ publicDir: directory })).toEqual([]);

    await sharp({
      create: { width: 192, height: 192, channels: 4, background: "#2563eb" },
    })
      .png()
      .toFile(join(directory, "icon-192.png"));

    const issues = await checkBrandAssets({ publicDir: directory });
    expect(issues.join("\n")).toContain("does not reuse the favicon background");
  });
});
