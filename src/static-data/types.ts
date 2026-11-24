export type CopyValue =
  | string
  | number
  | boolean
  | null
  | readonly CopyValue[]
  | { readonly [key: string]: CopyValue };

export type SiteContent = { readonly [key: string]: CopyValue };

export type PageDefinition = {
  readonly id: string;
  readonly path: string;
  readonly name: string;
  readonly sections: readonly string[];
  readonly locale: string;
};
