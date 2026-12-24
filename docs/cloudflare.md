# Cloudflare Workers で動かす

Vercel の無料プラン（Hobby）は商用利用ができないため、Cloudflare Workers（無料プラン・商用可）へ移す準備。
Next.js は OpenNext（`@opennextjs/cloudflare`）で Workers 向けに組み立てる。

## 設定ファイル

| ファイル | 内容 |
|---|---|
| `wrangler.jsonc` | Worker の名前・互換日付・静的アセット |
| `open-next.config.ts` | 作り置き（incremental cache）の設定。ビルド時に作ったページだけを配り、データの作り置きは使わない |
| `next.config.ts` | `SITE_ENV` をビルド時に埋め込む |
| `lib/site-env.ts` | 本番サイトかどうか（`isProductionSite()`） |

## 作り置きについて

- 作り置きは Workers の静的アセットに入れる読み取り専用のもの。無料で、追加の保存場所はいらない。
- 読み取り専用なので、期限が来ても作り直せない。そのため次のようにしている。
  - `revalidate`（定期再生成）は使わない。日付や数字で変わるページは開かれるたびに作る（例: `/news` は `force-dynamic`）
  - `unstable_cache` は Cloudflare では効かない（毎回取り直す）。Vercel では今までどおり効く

## 本番かどうか

- Vercel: `VERCEL_ENV=production`
- Cloudflare: 本番のデプロイコマンドで `SITE_ENV=production` を付けて組み立てる
- 本番でないとき（仮の URL・プレビュー）は「ルール→遊ぶ」のクリック計測を止める
- アクセス解析: Vercel では `@vercel/analytics`。Cloudflare ではゾーン（bodopa.com）側で Web Analytics を有効にする（コード不要）

## コマンド

```bash
npm run cf:build     # OpenNext で組み立てる（next build を含む）
npm run cf:preview   # 手元で Workers と同じ仕組みで動かす（.dev.vars に環境変数が要る）
npm run cf:deploy    # 組み立てたものを本番として公開（作り置きの投入も含む）
npm run cf:upload    # 公開せずに新しい版だけ上げる（プレビュー用）
```

- Windows では OpenNext が警告を出す。本番の組み立ては Cloudflare 側（Linux）で行う。
- 手元で動かすときの `.dev.vars` は `.env.local` から作り、**コミットしない**（`.gitignore` 済み）。

## Workers Builds（GitHub 連携）の設定

Cloudflare の管理画面で GitHub リポジトリをつなぐ。

| 項目 | 値 |
|---|---|
| 本番ブランチ | `main` |
| ビルドコマンド | （空） |
| デプロイコマンド | `SITE_ENV=production npm run cf:build && npm run cf:deploy` |
| Enable Preview builds | オフ（作業ブランチの push ごとに組み立てないため） |
| ビルド用の変数 | `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

- `SITE_ENV=production` を付けて組み立てるため、ビルドコマンドは使わず、デプロイコマンドの中で組み立てる。
- 秘密の値（Supabase・Resend）は Worker の Secrets に登録する（`wrangler secret bulk`）。`NEXT_PUBLIC_*` はビルド時にも要るので、Workers Builds のビルド用変数にも登録する。
