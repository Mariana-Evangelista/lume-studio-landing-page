import { createReadStream } from "node:fs";
import { basename, join } from "node:path";
import { mediaRegistry } from "../../images/registry";
import { siteContentDocument } from "../studio/seed-value";
import { writeClient } from "./client";
import { loadSanityEnv } from "./env";
import { readImageRef } from "./media-url";

type Document = Record<string, unknown>;

function readMediaSlot(document: Document, field: string): Record<string, unknown> {
  const value = field.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[key];
  }, document);
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function setMediaSlot(
  document: Document,
  field: string,
  value: { image: { _type: "image"; asset: { _type: "reference"; _ref: string } }; alt: string },
): void {
  const keys = field.split(".");
  const name = keys.pop();
  if (!name) throw new Error(`Invalid media field "${field}".`);

  let target: Record<string, unknown> = document;
  for (const key of keys) {
    const current = target[key];
    target[key] = current && typeof current === "object" ? current : {};
    target = target[key] as Record<string, unknown>;
  }
  target[name] = value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  loadSanityEnv();
  if (args.includes("--production")) process.env.SANITY_DATASET = "production";

  const client = writeClient();
  const reset = args.includes("--reset");
  const existing = reset
    ? null
    : ((await client.fetch(`*[_id == "siteContent"][0]`)) as Document | null);
  const document: Document = existing ?? siteContentDocument();

  let uploaded = 0;
  for (const slot of mediaRegistry) {
    if (readImageRef(document, slot.field)) continue;

    const absolute = join(process.cwd(), slot.sourcePath);
    const asset = await client.assets.upload("image", createReadStream(absolute), {
      filename: basename(absolute),
    });
    const existingAlt = readMediaSlot(document, slot.field).alt;
    const alt = typeof existingAlt === "string" && existingAlt.length > 0 ? existingAlt : slot.alt;
    setMediaSlot(document, slot.field, {
      image: { _type: "image", asset: { _type: "reference", _ref: asset._id } },
      alt,
    });
    uploaded += 1;
  }

  await client.createOrReplace(document as Document & { _id: string; _type: string });
  console.warn(
    uploaded > 0
      ? `Sanity baseline seeded with ${uploaded} image(s).`
      : "Sanity baseline already has its media; nothing to seed.",
  );
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
