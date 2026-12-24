import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloudflare ではビルド時の環境変数が実行時に残らないため、本番かどうかをビルド時に埋め込む（lib/site-env.ts）
  env: {
    SITE_ENV: process.env.SITE_ENV ?? "",
  },
};

export default nextConfig;
