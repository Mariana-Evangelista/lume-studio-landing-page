import type { APIRoute } from "astro";
import { readClient } from "../../../sanity/cli/client";
import { falsePrerender } from "../../../sanity/preview/prerender-flag";

export const prerender = falsePrerender;

export const GET: APIRoute = async () => {
  const status = await readClient().fetch(`*[_id == "deploymentStatus"][0]{..., deployedRev}`);
  return new Response(JSON.stringify(status ?? null), {
    status: status ? 200 : 404,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
};
