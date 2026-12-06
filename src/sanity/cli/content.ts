import { checkCopy, promoteCopy } from "./copy";
import type { QueryClient } from "./client-types";
import { checkMediaManifest, promoteMedia } from "./media";

export type PromoteContentOptions = {
  readonly root: string;
  readonly client: QueryClient;
  readonly projectId: string;
  readonly dataset: string;
  readonly drafts?: boolean;
  readonly dryRun?: boolean;
  readonly force?: boolean;
  readonly strict?: boolean;
  readonly allowSameAlt?: boolean;
};

export async function promoteContent(options: PromoteContentOptions): Promise<{
  readonly media: Awaited<ReturnType<typeof promoteMedia>>;
  readonly copy: Awaited<ReturnType<typeof promoteCopy>>;
}> {
  const media = await promoteMedia({
    root: options.root,
    client: options.client,
    projectId: options.projectId,
    dataset: options.dataset,
    dryRun: options.dryRun,
    allowSameAlt: options.allowSameAlt,
  });
  const copy = await promoteCopy({
    root: options.root,
    client: options.client,
    drafts: options.drafts,
    dryRun: options.dryRun,
    force: options.force,
    strict: options.strict,
  });
  return { media, copy };
}

export async function checkContent(options: PromoteContentOptions): Promise<{
  readonly media: Awaited<ReturnType<typeof checkMediaManifest>>;
  readonly copy: Awaited<ReturnType<typeof checkCopy>>;
}> {
  const media = await checkMediaManifest(options.root);
  const copy = await checkCopy({
    root: options.root,
    client: options.client,
    drafts: options.drafts,
    force: options.force,
  });
  return { media, copy };
}
