import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const headersPath = join(root, "public", "_headers");
const configPath = join(root, ".vercel", "output", "config.json");

function parseHeaders(source) {
  const headers = [];
  let current = null;

  for (const rawLine of source.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    if (!/^\s/.test(rawLine)) {
      current = { source: normalizeSource(rawLine.trim()), headers: [] };
      headers.push(current);
      continue;
    }
    if (!current) continue;
    const separator = rawLine.indexOf(":");
    if (separator < 0) continue;
    current.headers.push({
      key: rawLine.slice(0, separator).trim(),
      value: rawLine.slice(separator + 1).trim(),
    });
  }

  return headers.filter((entry) => entry.headers.length > 0);
}

function normalizeSource(source) {
  if (source.endsWith("/*")) return `${source.slice(0, -2)}/(.*)`;
  return source;
}

if (!existsSync(headersPath)) {
  console.warn("No public/_headers file; nothing to mirror into the host config.");
  process.exit(0);
}

if (!existsSync(configPath)) {
  console.error(`Missing ${configPath}. Run vercel build before mirroring headers.`);
  process.exit(1);
}

const config = JSON.parse(readFileSync(configPath, "utf8"));
config.headers = parseHeaders(readFileSync(headersPath, "utf8"));
writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
console.warn(`Mirrored ${config.headers.length} header rule(s) into .vercel/output/config.json.`);
