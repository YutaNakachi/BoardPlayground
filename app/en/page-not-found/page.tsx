import type { Metadata } from "next";
import NotFound from "../not-found";

/** Cloudflare の入口（cloudflare/worker.mjs）が、/en/ 以下のサイトにない URL へ 404 として返す作り置きのページ */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function PageNotFound() {
  return <NotFound />;
}
