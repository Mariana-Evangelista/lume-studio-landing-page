import { expect, test } from "@playwright/test";
import type { AstroIntegration } from "astro";
import { withoutStudioRoute } from "../../src/sanity/studio/without-studio-route";

type InjectedRoute = { entryPoint: string; pattern: string };

type FakeIntegration = {
  name: string;
  hooks: Record<string, (context: { injectRoute: (route: InjectedRoute) => void }) => void>;
};

function fakeIntegration(injected: InjectedRoute[]): FakeIntegration {
  return {
    name: "fake-sanity",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        for (const route of injected) injectRoute(route);
      },
    },
  };
}

function wrap(integration: FakeIntegration): AstroIntegration {
  return withoutStudioRoute(integration as unknown as AstroIntegration);
}

function runSetup(integration: AstroIntegration): InjectedRoute[] {
  const injected: InjectedRoute[] = [];
  const hooks = integration.hooks as unknown as FakeIntegration["hooks"];
  hooks["astro:config:setup"]({
    injectRoute: (route) => injected.push(route),
  });
  return injected;
}

test.describe("withoutStudioRoute", () => {
  test("drops the Studio route injected by @sanity/astro", () => {
    const routes = runSetup(
      wrap(
        fakeIntegration([
          { entryPoint: "@sanity/astro/studio/studio-route-hash.astro", pattern: "/admin" },
          { entryPoint: "./src/pages/other.astro", pattern: "/other" },
        ]),
      ),
    );

    expect(routes).toEqual([{ entryPoint: "./src/pages/other.astro", pattern: "/other" }]);
  });

  test("keeps every non-Studio route and the integration identity", () => {
    const integration = wrap(
      fakeIntegration([
        { entryPoint: "@sanity/astro/studio/studio-route.astro", pattern: "/admin" },
      ]),
    );

    expect(integration.name).toBe("fake-sanity");
    expect(runSetup(integration)).toEqual([]);
  });
});
