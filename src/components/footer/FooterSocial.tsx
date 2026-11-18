import type { IconType } from "react-icons";
import { FaInstagram, FaXTwitter, FaYoutube } from "react-icons/fa6";
import type {
  FooterSocialIcon,
  FooterSocialProps,
} from "../../types/footer";

const icons: Record<FooterSocialIcon, IconType> = {
  instagram: FaInstagram,
  x: FaXTwitter,
  youtube: FaYoutube,
};

const baseClass =
  "inline-flex size-10 items-center justify-center rounded-full border border-border text-foreground";

export default function FooterSocial({ links }: FooterSocialProps) {
  return (
    <ul className="flex items-center gap-3">
      {links.map(({ label, icon, href }) => {
        const Icon = icons[icon];

        return (
          <li key={icon}>
            {href ? (
              <a
                href={href}
                aria-label={label}
                className={`${baseClass} transition-colors hover:border-primary hover:text-primary`}
              >
                <Icon aria-hidden="true" className="size-4" />
              </a>
            ) : (
              <span
                role="link"
                aria-label={label}
                aria-disabled="true"
                className={baseClass}
              >
                <Icon aria-hidden="true" className="size-4" />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
