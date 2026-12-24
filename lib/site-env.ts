/**
 * 本番サイト（bodopa.com）として組み立てたかどうか。
 * - Vercel: 本番デプロイのとき VERCEL_ENV=production
 * - Cloudflare: 本番用のデプロイコマンドで SITE_ENV=production を付けて組み立てる（next.config.ts でビルド時に埋め込む）
 * 仮の URL やプレビューでは false になり、アクセス解析やクリック計測で本番の数字を汚さない。
 */
export function isProductionSite(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.SITE_ENV === "production";
}
