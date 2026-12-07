import { defineArrayMember, defineField, defineType } from "sanity";
import { DeploymentStatusBanner } from "../deployment-status-banner";
import { deploymentStatusLabel } from "../deployment-status";

export const deploymentStatus = defineType({
  name: "deploymentStatus",
  title: "Deploy status",
  type: "document",
  fields: [
    defineField({ name: "environment", title: "Environment", type: "string", readOnly: true }),
    defineField({
      name: "status",
      title: "Status",
      type: "string",
      readOnly: true,
      components: { input: DeploymentStatusBanner },
    }),
    defineField({ name: "mode", title: "Mode", type: "string", readOnly: true }),
    defineField({ name: "step", title: "Current step", type: "string", readOnly: true }),
    defineField({ name: "progress", title: "Progress", type: "number", readOnly: true }),
    defineField({
      name: "steps",
      title: "Steps",
      type: "array",
      readOnly: true,
      of: [
        defineArrayMember({
          type: "object",
          name: "deploymentStep",
          fields: [
            defineField({ name: "id", title: "Id", type: "string", readOnly: true }),
            defineField({ name: "label", title: "Label", type: "string", readOnly: true }),
            defineField({ name: "status", title: "Status", type: "string", readOnly: true }),
            defineField({ name: "startedAt", title: "Started at", type: "string", readOnly: true }),
            defineField({
              name: "finishedAt",
              title: "Finished at",
              type: "string",
              readOnly: true,
            }),
            defineField({ name: "message", title: "Message", type: "text", readOnly: true }),
          ],
        }),
      ],
    }),
    defineField({
      name: "documentRev",
      title: "Document revision",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "requestedRev",
      title: "Requested revision",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "deployedRev",
      title: "Deployed revision",
      type: "string",
      readOnly: true,
    }),
    defineField({ name: "deploymentId", title: "Deployment id", type: "string", readOnly: true }),
    defineField({ name: "readyState", title: "Ready state", type: "string", readOnly: true }),
    defineField({ name: "requestedAt", title: "Requested at", type: "datetime", readOnly: true }),
    defineField({ name: "updatedAt", title: "Updated at", type: "datetime", readOnly: true }),
    defineField({ name: "finishedAt", title: "Finished at", type: "datetime", readOnly: true }),
    defineField({ name: "deployUrl", title: "Deploy URL", type: "url", readOnly: true }),
    defineField({ name: "runUrl", title: "Run URL", type: "url", readOnly: true }),
    defineField({ name: "failureReason", title: "Failure reason", type: "text", readOnly: true }),
    defineField({ name: "failureCode", title: "Failure code", type: "string", readOnly: true }),
    defineField({ name: "failureDetail", title: "Failure detail", type: "text", readOnly: true }),
  ],
  preview: {
    select: {
      status: "status",
      environment: "environment",
      requestedAt: "requestedAt",
    },
    prepare: ({ status, environment, requestedAt }) => ({
      title: deploymentStatusLabel(typeof status === "string" ? status : undefined),
      subtitle: [environment, requestedAt].filter(Boolean).join(" · "),
    }),
  },
});
