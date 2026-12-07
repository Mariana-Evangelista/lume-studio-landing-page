import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  deploymentStatusLabel,
  pollDeploymentStatus,
} from "../../../src/sanity/studio/deployment-status";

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

test.describe("deployment status polling", () => {
  test("stops after the timeout and keeps the latest run link", async () => {
    let clock = 0;

    const result = await pollDeploymentStatus({
      fetchStatus: async () => ({
        status: "queued",
        runUrl: "https://github.com/lume-studio/website/actions/runs/4821",
      }),
      timeoutMs: 30,
      intervalMs: 10,
      now: () => clock,
      sleep: async (milliseconds) => {
        clock += milliseconds;
      },
    });

    expect(result.timedOut).toBe(true);
    expect(result.record?.runUrl).toBe("https://github.com/lume-studio/website/actions/runs/4821");
  });

  test("returns a terminal status without waiting", async () => {
    let calls = 0;

    const result = await pollDeploymentStatus({
      fetchStatus: async () => {
        calls += 1;
        return {
          status: "deployed",
          runUrl: "https://github.com/lume-studio/website/actions/runs/4822",
        };
      },
    });

    expect(result.timedOut).toBe(false);
    expect(result.record).toEqual({
      status: "deployed",
      runUrl: "https://github.com/lume-studio/website/actions/runs/4822",
    });
    expect(calls).toBe(1);
  });

  test("reports every poll through onUpdate", async () => {
    let clock = 0;
    let index = 0;
    const records = [{ status: "queued" }, { status: "testing" }, { status: "tested" }];
    const updates: string[] = [];

    const result = await pollDeploymentStatus({
      fetchStatus: async () => records[Math.min(index, records.length - 1)],
      onUpdate: (record) => updates.push(record.status ?? ""),
      timeoutMs: 100,
      intervalMs: 10,
      now: () => clock,
      sleep: async (milliseconds) => {
        clock += milliseconds;
        index += 1;
      },
    });

    expect(result.record?.status).toBe("tested");
    expect(updates).toEqual(["queued", "testing", "tested"]);
  });

  test("labels known, custom and missing states", () => {
    expect(deploymentStatusLabel("testing")).toBe("Running tests");
    expect(deploymentStatusLabel("custom")).toBe("custom");
    expect(deploymentStatusLabel(undefined)).toBe("No status yet");
  });
});

test("document actions avoid deprecated callbacks", async () => {
  const files = await Promise.all([
    readFile(join(process.cwd(), "src/sanity/studio/import-site-copy-action.tsx"), "utf8"),
    readFile(join(process.cwd(), "src/sanity/studio/dev-publish-action.tsx"), "utf8"),
  ]);

  expect(files.join("\n")).not.toContain("onComplete");
});
