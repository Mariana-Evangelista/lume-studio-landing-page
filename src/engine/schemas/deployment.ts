import { z } from "zod";

export const DeploymentSchema = z
  .object({
    mode: z.enum(["static", "server"]).default("static"),
    adapter: z.enum(["node", "vercel", "netlify", "cloudflare"]).optional(),
    prerender: z.array(z.string().min(1)).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.mode === "server" && !value.adapter) {
      ctx.addIssue({
        code: "custom",
        path: ["adapter"],
        message: "deployment.adapter is required when deployment.mode is \"server\".",
      });
    }
  })
  .default({ mode: "static", prerender: [] });

export type Deployment = z.infer<typeof DeploymentSchema>;
