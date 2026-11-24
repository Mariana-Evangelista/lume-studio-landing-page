export type CopyValue =
  | string
  | number
  | boolean
  | null
  | CopyValue[]
  | { [key: string]: CopyValue };

export type SiteContent = Record<string, CopyValue>;

export type PageDefinition = {
  readonly id: string;
  readonly path: string;
  readonly name: string;
  readonly sections: readonly string[];
  readonly locale: string;
};
