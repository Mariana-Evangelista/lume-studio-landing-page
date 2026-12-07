export type PreviewSectionAttributes = {
  readonly cta?: string;
  readonly links?: readonly string[];
};

export type PreviewDataAttributes = {
  readonly sections: Record<string, PreviewSectionAttributes>;
  readonly media: Record<string, string>;
};

export type PreviewLocals = {
  previewDataAttributes?: PreviewDataAttributes;
};

export function readPreviewDataAttributes(locals: unknown): PreviewDataAttributes | undefined {
  return (locals as PreviewLocals).previewDataAttributes;
}
