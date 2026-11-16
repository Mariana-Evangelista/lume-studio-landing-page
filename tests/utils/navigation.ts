import type { Page, Response } from "@playwright/test";

const FONT_WAIT_MS = 1500;

/**
 * Navigates with a bounded font wait so layouts settle before assertions and
 * screenshots without letting a stalled font request hang the test run.
 */
export const gotoPage = async (
  page: Page,
  path: string,
): Promise<Response | null> => {
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });

  await page.evaluate(async (timeout) => {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, timeout)),
    ]);
  }, FONT_WAIT_MS);

  return response;
};
