import { expect, test } from "@playwright/test";

type CspViolation = {
  readonly directive: string;
  readonly blockedUri: string;
};

test("admin route mounts the Studio without console errors or CSP violations", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.addInitScript(() => {
    const violations: CspViolation[] = [];
    Object.assign(globalThis, { __cspViolations: violations });

    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push({
        directive: event.violatedDirective,
        blockedUri: event.blockedURI,
      });
    });
  });

  const response = await page.goto("/admin", { waitUntil: "domcontentloaded" });

  expect(response?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[http-equiv="content-security-policy"]')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('link[rel="alternate"]')).toHaveCount(0);
  await expect(page.locator("header")).toHaveCount(0);
  await expect(page.locator("footer")).toHaveCount(0);
  await expect(page.locator("astro-island")).toHaveCount(1);

  await page.waitForLoadState("networkidle");

  const cspViolations = await page.evaluate(
    () => (globalThis as { __cspViolations?: CspViolation[] }).__cspViolations ?? [],
  );

  expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toHaveLength(0);
  expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toHaveLength(0);
  expect(cspViolations, `CSP violations: ${JSON.stringify(cspViolations)}`).toHaveLength(0);
});
