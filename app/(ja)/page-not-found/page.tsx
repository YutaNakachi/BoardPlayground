import type { Metadata } from "next";
import NotFound from "../not-found";

/** Cloudflare の入口（cloudflare/worker.mjs）が、サイトにない URL へ 404 として返す作り置きのページ */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "ページが見つかりません",
  robots: { index: false },
  alternates: { canonical: null },
};

export default function PageNotFound() {
  return <NotFound />;
}
