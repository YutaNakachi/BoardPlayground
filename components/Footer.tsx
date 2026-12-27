import Link from "@/components/AppLink";
import { AnalyticsConsent } from "./AnalyticsConsent";
import { SiteBrand } from "@/components/SiteBrand";
import { SITE_CONTAINER_CLASS } from "@/lib/site-layout";
import {
  COPYRIGHT_YEAR,
  FOOTER_NAV_LINKS,
  SITE_NAME,
} from "@/lib/site";

export function Footer() {
  return (
    <footer className="border-t border-surface-border bg-surface/80">
      <div className={`${SITE_CONTAINER_CLASS} py-8`}>
        <div className="flex flex-col items-center gap-6 text-center sm:gap-8">
          <SiteBrand variant="footer" />
          <nav aria-label="フッターナビゲーション">
            <ul className="flex flex-wrap items-center justify-center gap-x-3 text-sm text-fg-muted">
              {FOOTER_NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-11 items-center px-1 transition hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <AnalyticsConsent />
          <p className="text-xs text-fg-subtle">
            © {COPYRIGHT_YEAR} {SITE_NAME}
          </p>
        </div>
      </div>
    </footer>
  );
}
