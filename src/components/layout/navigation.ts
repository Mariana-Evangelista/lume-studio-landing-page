export interface NavLink {
  label: string;
  href: string;
}

export const navLinks: NavLink[] = [
  { label: "Home", href: "#home" },
  { label: "About Me", href: "#about" },
  { label: "Services", href: "#services" },
  { label: "Projects", href: "#projects" },
  { label: "Contact Me", href: "#contact" },
];

export const footerNavColumns: NavLink[][] = [
  [
    { label: "Home", href: "#home" },
    { label: "About Me", href: "#about" },
  ],
  [
    { label: "Services", href: "#services" },
    { label: "Projects", href: "#projects" },
    { label: "Contact Me", href: "#contact" },
  ],
];
