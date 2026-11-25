import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { resolveClassToken } from "../../src/engine/checks/tailwind-canonical";
import { parseThemeCss } from "../../src/engine/checks/tailwind-theme";

async function main(): Promise<void> {
  const input = process.argv.slice(2).join(" ").trim();

  if (!input) {
    console.error('Usage: npm run suggest:tailwind -- "w-[32rem] md:p-[2rem]"');
    process.exitCode = 1;
    return;
  }

  const css = await readFile(resolve(process.cwd(), "src/styles/global.css"), "utf8").catch(
    () => "",
  );
  const theme = parseThemeCss(css);
  let hasWarning = false;

  for (const token of input.split(/\s+/)) {
    const result = resolveClassToken(token, theme);

    if (result.status === "canonical") {
      console.warn(`${token} -> ${result.suggestion}`);
    } else if (result.status === "warning") {
      hasWarning = true;
      console.warn(`${token} -> no canonical utility (${result.reason})`);
    } else {
      console.warn(`${token} -> already canonical or not an arbitrary value`);
    }
  }

  if (hasWarning) {
    console.warn("No gate failure: arbitrary values without a canonical utility stay allowed.");
  }
}

void main();
