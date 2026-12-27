import type { Metadata } from "next";
import { AnalyticsConsent } from "@/components/AnalyticsConsent";
import Image from "next/image";
import { LanguageLink } from "@/components/LanguageLink";
import { SiteDocument } from "@/components/SiteDocument";
import { BRAND_ASSETS } from "@/lib/brand";
import { locales } from "@/lib/i18n";
import { home } from "@/lib/i18n/en";
import { SITE_URL } from "@/lib/site";
import { SITE_CONTAINER_CLASS } from "@/lib/site-layout";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: locales.en.name, template: `%s — ${locales.en.name}` },
};

export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteDocument locale="en">
      <a href="#main-content" className="sr-only focus:not-sr-only">{home.skip}</a>
      <header className="border-b border-surface-border bg-surface">
        <div className={`${SITE_CONTAINER_CLASS} flex h-14 items-center justify-between`}>
          <a className="flex min-h-11 items-center gap-2 font-display font-bold" href={locales.en.home}>
            <Image src={BRAND_ASSETS.symbol} width={32} height={32} alt="" />
            {locales.en.name}
          </a>
          <LanguageLink to="ja" />
        </div>
      </header>
      <main id="main-content">{children}</main>
      <footer className="border-t border-surface-border bg-surface">
        <div className={`${SITE_CONTAINER_CLASS} flex items-center justify-between py-5 text-sm text-fg-muted`}>
          {locales.en.name}
          <AnalyticsConsent en />
          <LanguageLink to="ja" />
        </div>
      </footer>
    </SiteDocument>
  );
}
