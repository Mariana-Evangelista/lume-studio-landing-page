import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { PageSpecV2Schema } from "../src/engine/schemas";

async function main() {
  const jsonSchema = z.toJSONSchema(PageSpecV2Schema, {
    target: "draft-2020-12",
    io: "input",
  });

  const outputPath = resolve(process.cwd(), "page-spec.schema.json");

  await writeFile(
    outputPath,
    JSON.stringify(jsonSchema, null, 2),
    "utf-8"
  );

  console.warn(`✅ JSON Schema generated at: ${outputPath}`);
}

main();