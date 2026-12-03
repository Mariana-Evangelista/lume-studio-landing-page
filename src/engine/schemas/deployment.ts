import { z } from "zod";

/**
 * `adapter` identifies the deployment host and selects the adapter package and
 * the native header configuration. It is never hardcoded in product code.
 */
export const DeploymentSchema = z
  .object({
    mode: z.enum(["static", "server"]).default("static"),
    adapter: z.enum(["node", "vercel", "netlify", "cloudflare"]).optional(),
    prerender: z.array(z.string().min(1)).default([]),
    pipeline: z.enum(["none", "github-actions"]).default("none"),
    productionBranch: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.mode === "server" && !value.adapter) {
      ctx.addIssue({
        code: "custom",
        path: ["adapter"],
        message: "deployment.adapter is required when deployment.mode is \"server\".",
      });
    }
    if (value.pipeline === "github-actions" && !value.productionBranch) {
      ctx.addIssue({
        code: "custom",
        path: ["productionBranch"],
        message: "deployment.productionBranch is required for the github-actions pipeline.",
      });
    }
  })
  .default({ mode: "static", prerender: [], pipeline: "none" });

export type Deployment = z.infer<typeof DeploymentSchema>;
