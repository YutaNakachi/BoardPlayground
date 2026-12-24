import { Geist, M_PLUS_Rounded_1c } from "next/font/google";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { JsonLd } from "@/components/seo/JsonLd";
import type { Locale } from "@/lib/i18n";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import "@/app/globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const display = M_PLUS_Rounded_1c({
  weight: ["700", "800"],
  subsets: ["latin"],
  variable: "--font-display",
});

export function SiteDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <html lang={locale}>
      <body className={`${geistSans.variable} ${display.variable} font-sans antialiased`}>
        <JsonLd data={[websiteJsonLd(), organizationJsonLd()]} />
        {children}
        {/* Vercel のアクセス解析は Vercel の本番だけで動く。Cloudflare ではゾーン側の Web Analytics を使う */}
        {process.env.VERCEL_ENV === "production" && <SiteAnalytics />}
      </body>
    </html>
  );
}
