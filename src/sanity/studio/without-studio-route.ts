import type { AstroIntegration } from "astro";

const STUDIO_ROUTE_ENTRYPOINTS = [
  "@sanity/astro/studio/studio-route-hash.astro",
  "@sanity/astro/studio/studio-route.astro",
];

type InjectedRoute = {
  entryPoint?: string;
  entrypoint?: string;
};

type SetupContext = {
  injectRoute: (route: InjectedRoute) => void;
};

type SetupHook = (context: SetupContext) => void | Promise<void>;

type HookMap = Record<string, unknown>;

function isStudioRoute(route: InjectedRoute): boolean {
  const entryPoint = route.entryPoint ?? route.entrypoint ?? "";
  return STUDIO_ROUTE_ENTRYPOINTS.includes(entryPoint);
}

function wrapHooks(hooks: HookMap): HookMap {
  const setup = hooks["astro:config:setup"];
  if (typeof setup !== "function") return hooks;

  return {
    ...hooks,
    "astro:config:setup": (context: SetupContext) =>
      (setup as SetupHook)({
        ...context,
        injectRoute: (route: InjectedRoute) => {
          if (isStudioRoute(route)) return;
          context.injectRoute(route);
        },
      }),
  };
}

export function withoutStudioRoute(integration: AstroIntegration): AstroIntegration {
  const hooks = integration.hooks;

  if (Array.isArray(hooks)) {
    return {
      ...integration,
      hooks: hooks.map((hook) =>
        wrapHooks(hook as HookMap),
      ) as unknown as AstroIntegration["hooks"],
    };
  }

  return {
    ...integration,
    hooks: wrapHooks(hooks as HookMap) as AstroIntegration["hooks"],
  };
}
