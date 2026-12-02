import { site } from "../../config/site";

const productionOrigin = new URL(site.url).origin;

export function isPreviewRequestAllowed(requestUrl: string): boolean {
  try {
    return new URL(requestUrl).origin !== productionOrigin;
  } catch {
    return false;
  }
}
