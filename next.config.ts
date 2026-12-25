import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloudflare では画像の縮小が使えず、/_next/image は元の画像を Worker 経由で返すだけになる。
  // 静的ファイルとして直接出せば、無料枠のリクエスト数に数えられない。
  images: { unoptimized: true },
  // Cloudflare ではビルド時の環境変数が実行時に残らないため、本番かどうかをビルド時に埋め込む（lib/site-env.ts）
  env: {
    SITE_ENV: process.env.SITE_ENV ?? "",
  },
};

export default nextConfig;
