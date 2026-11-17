import type { HeaderMobileItemSpacing } from "../../../types/header";

/**
 * Desktop nav items share one target height so the dropdown trigger lines up
 * with plain links without per-item padding tweaks.
 */
export const desktopNavItemClass =
  "inline-flex min-h-11 items-center px-3 text-xs font-medium uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground";

export const desktopNavLinkClass = desktopNavItemClass;

export const mobileMenuSpacingClass: Record<
  HeaderMobileItemSpacing,
  string
> = {
  top: "block py-4 text-lg font-medium text-foreground transition-colors hover:text-primary",
  lead: "block pb-1 pt-4 text-lg font-medium text-foreground transition-colors hover:text-primary",
  sub: "block py-3 pl-5 text-base text-muted-foreground transition-colors hover:text-foreground",
};
