export type StudioSection = {
  readonly id: string;
  readonly title: string;
};

export type StudioPage = {
  readonly id: string;
  readonly title: string;
  readonly sections: readonly StudioSection[];
};

export const studioPages: readonly StudioPage[] = [
  {
    id: "index",
    title: "Home",
    sections: [
      { id: "header", title: "Header" },
      { id: "hero", title: "Hero" },
      { id: "aboutIntroduction", title: "Introduction" },
      { id: "aboutClasses", title: "Classes" },
      { id: "aboutFirstVisit", title: "First visit" },
      { id: "aboutInstructors", title: "Instructors" },
      { id: "aboutTestimonials", title: "Testimonials" },
      { id: "pricing", title: "Pricing" },
      { id: "faq", title: "FAQ" },
      { id: "visitDetails", title: "Visit details" },
      { id: "footer", title: "Footer" },
    ],
  },
];
