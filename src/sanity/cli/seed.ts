import { createReadStream } from "node:fs";
import { basename, join } from "node:path";
import { mediaRegistry } from "../../images/registry";
import { siteContentDocument } from "../studio/seed-value";
import { writeClient } from "./client";
import { readImageRef } from "./media-url";

type Document = Record<string, unknown>;

function setMediaSlot(
  document: Document,
  field: string,
  value: { image: { _type: "image"; asset: { _type: "reference"; _ref: string } }; alt: string },
): void {
  const [section, name] = field.split(".");
  const current = document[section];
  const sectionValue =
    current && typeof current === "object" ? (current as Record<string, unknown>) : {};
  sectionValue[name] = value;
  document[section] = sectionValue;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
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
    const [section, name] = slot.field.split(".");
    const sectionValue = (document[section] as Record<string, unknown> | undefined) ?? {};
    const media = (sectionValue[name] as { alt?: unknown } | undefined) ?? {};
    const alt = typeof media.alt === "string" && media.alt.length > 0 ? media.alt : slot.alt;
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
