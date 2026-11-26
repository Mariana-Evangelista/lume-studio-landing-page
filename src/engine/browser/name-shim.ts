import type { Page } from "@playwright/test";

const NAME_SHIM = "globalThis.__name ??= (target) => target;";

export async function installEsbuildNameShim(page: Page): Promise<void> {
  await page.evaluate(NAME_SHIM);
}
