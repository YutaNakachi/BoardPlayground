import type { Metadata, Viewport } from "next";
import { SiteDocument } from "@/components/SiteDocument";
import { Suspense } from "react";
import { CatalogSidebarProvider } from "@/components/CatalogSidebarContext";
import { CatalogUrlSync } from "@/components/CatalogUrlSync";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { PlayStatsProvider } from "@/components/PlayStatsProvider";
import { SiteSidebar } from "@/components/SiteSidebar";
import { getAllGames } from "@/lib/games";
import { SITE_DESCRIPTION, SITE_NAME, SITE_NAME_EN, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} (${SITE_NAME_EN}) — ブラウザで遊べるボードゲーム（無料）`,
    template: `%s — ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  // 各ページの canonical は自身のパス（クエリ文字列なし）。個別ページで上書き可
  alternates: { canonical: "./" },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    siteName: SITE_NAME,
  },
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  themeColor: "#12101a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const games = getAllGames();

  return (
    <SiteDocument locale="ja">
      <CatalogSidebarProvider games={games}>
        <Suspense fallback={null}>
          <CatalogUrlSync />
        </Suspense>
        <PlayStatsProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent-strong focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
          >
            本文へスキップ
          </a>
          <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip">
            <Header />
            <SiteSidebar />
            <main id="main-content" className="flex-1">
              {children}
            </main>
            <Footer />
          </div>
        </PlayStatsProvider>
      </CatalogSidebarProvider>
    </SiteDocument>
  );
}
