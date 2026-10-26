import { useEffect, useState } from "react";
import { FiGlobe, FiMenu, FiX } from "react-icons/fi";
import { navLinks } from "./navigation";

export default function MobileMenu() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const closeOnDesktop = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) setOpen(false);
    };

    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeOnDesktop);

    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeOnDesktop);
    };
  }, []);

  return (
    <div className="relative lg:hidden">
      <button
        type="button"
        data-testid="menu-button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setOpen((current) => !current)}
        className="grid h-11 w-11 place-items-center rounded-full border border-content/25 text-surface transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-primary"
      >
        {open ? (
          <FiX aria-hidden="true" className="h-5 w-5" />
        ) : (
          <FiMenu aria-hidden="true" className="h-5 w-5" />
        )}
      </button>

      <div
        id="mobile-menu"
        data-testid="mobile-menu"
        hidden={!open}
        className="absolute top-full right-0 mt-3 w-72 max-w-[85vw] rounded-card border border-ink-line/60 bg-night-soft p-4 shadow-elevated ring-1 ring-surface/5"
      >
        <nav aria-label="Mobile primary">
          <ul className="space-y-1">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-sm px-3 py-2.5 text-sm font-medium tracking-wide text-content transition-colors hover:bg-night hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-4 border-t border-ink-line/50 pt-4">
          <button
            type="button"
            aria-label="Change language — current language is English"
            className="inline-flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs font-medium tracking-wide text-content transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-primary"
          >
            <FiGlobe aria-hidden="true" className="h-4 w-4" />
            <span>EN</span>
          </button>
        </div>
      </div>
    </div>
  );
}
