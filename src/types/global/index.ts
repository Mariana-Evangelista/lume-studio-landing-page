export type StructuredData = Record<string, unknown>;

export interface PageSpecProject {
  id: string;
  name: string;
  language: string;
  baseUrl: string;
  siteType: string;
}

export interface PageSpecSeo {
  title: string;
  description: string;
  canonical: string;
  keywords: string[];
  ogImage: string;
  structuredData: StructuredData[];
  robots: string;
}

export interface PageSpecSection {
  id: string;
  type: string;
  order: number;
  copy: Record<string, unknown>;
}

export interface PageSpec {
  project: PageSpecProject;
  seo: PageSpecSeo;
  content: {
    sections: PageSpecSection[];
  };
}

export interface SiteConfig {
  name: string;
  title: string;
  description: string;
  url: string;
  canonical: string;
  language: string;
  locale: string;
  robots: string;
  keywords: string[];
  ogImage: string;
  twitterCard: "summary_large_image";
  structuredData: StructuredData[];
}
