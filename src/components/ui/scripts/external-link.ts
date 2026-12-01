import { site } from "../../../config/site";

export const EXTERNAL_LINK_HINT = "opens in a new tab";

export function isExternalHref(href: string): boolean {
  try {
    const destination = new URL(href, site.url);
    const isHttp = destination.protocol === "http:" || destination.protocol === "https:";
    return isHttp && destination.origin !== new URL(site.url).origin;
  } catch {
    return false;
  }
}
