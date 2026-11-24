import { z } from "zod";

const DesignReferenceEntrySchema = z
  .object({
    role: z.string().optional(),
    directionFit: z.string().optional(),
    evidenceCount: z.number().int().nonnegative().optional(),
  })
  .catchall(z.unknown());

export const DesignReportSchema = z
  .object({
    chosenDirection: z.string().optional(),
    humanDirectionNote: z.string().optional(),
    effectiveTokens: z.record(z.string(), z.unknown()).default({}),
    structure: z.unknown().optional(),
    copySummary: z.unknown().optional(),
    assetUsage: z.array(z.unknown()).default([]),
    references: z.array(DesignReferenceEntrySchema).default([]),
    referenceBoard: z.unknown().optional(),
    researchCoverage: z.unknown().optional(),
    visualBriefDigest: z.string().optional(),
    junctionResult: z.unknown().optional(),
    visualAudit: z.unknown().optional(),
    elevationResult: z.unknown().optional(),
    qualityGateResult: z.enum(["pass", "fail", "warn", "unknown"]).optional(),
  })
  .catchall(z.unknown());

export type DesignReport = z.infer<typeof DesignReportSchema>;
