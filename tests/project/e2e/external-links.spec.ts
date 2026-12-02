import { expect, test } from "@playwright/test";
import { EXTERNAL_LINK_HINT } from "../../../src/components/ui/scripts/external-link";
import { openIndexPage } from "./support";

test("external links open in a new tab and announce the destination", async ({ page }) => {
  await openIndexPage(page);

  const pageOrigin = new URL(page.url()).origin;
  const links = await page.locator("a[href]").evaluateAll((nodes) =>
    nodes.map((node) => {
      const anchor = node as HTMLAnchorElement;

      return {
        href: anchor.href,
        rel: anchor.getAttribute("rel") ?? "",
        target: anchor.getAttribute("target"),
        text: (anchor.textContent ?? "").replace(/\s+/g, " ").trim(),
      };
    }),
  );

  const externalLinks = links.filter((link) => {
    try {
      const destination = new URL(link.href);
      const isHttp = destination.protocol === "http:" || destination.protocol === "https:";
      return isHttp && destination.origin !== pageOrigin;
    } catch {
      return false;
    }
  });

  expect(externalLinks.length).toBeGreaterThan(0);

  for (const link of externalLinks) {
    expect(link.target, link.href).toBe("_blank");
    expect(link.rel, link.href).toContain("noopener");
    expect(link.rel, link.href).toContain("noreferrer");
    expect(link.text.toLocaleLowerCase(), link.href).toContain(
      EXTERNAL_LINK_HINT.toLocaleLowerCase(),
    );
  }
});
