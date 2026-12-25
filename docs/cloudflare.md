# Cloudflare Workers で動かす

本番 https://bodopa.com は **2026-12-25 9:40（日本時間）に Vercel から Cloudflare Workers へ切り替えた**。Vercel の無料プラン（Hobby）は商用利用ができないため。
Next.js は OpenNext（`@opennextjs/cloudflare`）で Workers 向けに組み立てる。

## 設定ファイル

| ファイル | 内容 |
|---|---|
| `wrangler.jsonc` | Worker の名前・互換日付・静的アセット |
| `cloudflare/worker.mjs` | Worker の入口。作り置きのページ・404・使い回せる API を Next.js を動かさずに返し、それ以外を OpenNext に渡す |
| `lib/edge-pages.ts` | 入口でそのまま返すもの・使い回すものの判定 |
| `open-next.config.ts` | 作り置き（incremental cache）の設定。ビルド時に作ったページだけを配り、データの作り置きは使わない |
| `next.config.ts` | `SITE_ENV` をビルド時に埋め込む |
| `lib/site-env.ts` | 本番サイトかどうか（`isProductionSite()`） |

## 作り置きについて

- 作り置きは Workers の静的アセットに入れる読み取り専用のもの。無料で、追加の保存場所はいらない。
- 読み取り専用なので、期限が来ても作り直せない。そのため次のようにしている。
  - `revalidate`（定期再生成）は使わない
  - **ページはすべてビルド時に作る**（CPU 時間の上限のため。下の「無料プランの上限」）。日付や数字で変わる部分だけ、表示後にブラウザ側で最新にする
    - 日付（今日のおすすめ・お知らせの掲載日）: `hooks/useJstToday.ts`
    - プレイ数・ランキング: 最初はビルド時点の値（`lib/stats/build-counts.ts`）、表示後に `/api/stats/*` から取り直す
    - ビルドには秘密の鍵がないので、ビルド時点のプレイ数は公開中のサイトの `/api/stats/games` から取る。取れないときは最初だけ名前順になる
  - `unstable_cache` は Cloudflare では効かない。プレイ数などは入口で使い回す（下の「入口でそのまま返すもの」）。Vercel では今までどおり効く

## 入口でそのまま返すもの

CPU 時間を減らすため、`cloudflare/worker.mjs` が Next.js を動かさずに返す。

- **ビルド時に作ったページ**: `npm run cf:build` の最後に `scripts/cf-known-routes.ts` が HTML と RSC（サイト内の移動・先読み用）を静的アセットの `/cdn-cgi/_pages/` へ置く。応答に `x-page-source: static` が付く。特別なヘッダーや状態を持つページは対象にせず、OpenNext が返す。
- **招待リンク・観戦リンク**（`/play/…?room=`・`?watch=`）: 同じページを返すとき、LINE などに出る見出しと説明（`og:` / `twitter:`）だけを `lib/invite-preview.ts` の文言に差し替える。
- 自動操作のブラウザ（`HeadlessChrome`・`Playwright` を名乗るもの）で遊んだ分は、手元・本番とも数えない（`lib/stats/automated.ts`）。手元の確認も本番と同じ DB に記録されるため。画面を出すブラウザで確認するときは数えられるので注意する。
- **プレイ数・ランキング・稼働状況**（`/api/stats/games`・`/api/stats/ranking`・`/api/status`）: 返事を Cloudflare の拠点ごとに1分使い回す。`Cache-Control` に `s-maxage` が付いた成功時の返事だけが対象。使い回した返事には `x-api-source: shared` が付く。ブラウザには保存させない（入口で `no-store` に付け直す。付け直さないとゾーンの設定で4時間保存される）。
- **オンライン対戦（`/api/rooms/*`）は使い回さない**。使い回す API は `sharedApiKey()` に書いたものだけ。

## バックアップ

Supabase の無料プランには自動バックアップがないため、遊ばれた数を Cloudflare の KV（`STATS_BACKUP`、非公開・無料）へ毎日保存する（`lib/stats/backup.ts`）。

- 対象は `game_stats_total`・`game_stats_daily`・`game_rule_play_clicks_daily`。部屋の情報は一時的なもので名前も入るため、対象にしない。表の作りは `supabase/migrations/` にある。
- 日本時間の 3:20 に保存する。失敗したときは 4:20 と 5:20 にもう一度試す（`wrangler.jsonc` の `triggers`）。
- `daily/YYYY-MM-DD` は90日、`monthly/YYYY-MM`（その月の最後の分）はずっと残る。
- 最後に保存できた日時は https://bodopa.com/api/backup-status で見られる。36時間保存がないと下の「止まったときの通知」で知らせる。

戻すとき（消えた行と減った行だけを戻す。バックアップの後に増えた数は減らさない）:

```bash
npx wrangler kv key list --remote --binding STATS_BACKUP
npx wrangler kv key get --remote --binding STATS_BACKUP --text "daily/2026-12-25" > backup.json
npx tsx --env-file=.env.local scripts/restore-stats-backup.ts backup.json          # 何が戻るかを見るだけ
npx tsx --env-file=.env.local scripts/restore-stats-backup.ts backup.json --apply  # 実際に戻す
```

## 止まったときの通知

2か所から確かめる。見るものは同じ（`lib/site-check.mjs`）。

| 確かめる場所 | 間隔 | 知らせ方 |
|---|---|---|
| Cloudflare の定期実行（`lib/site-alert.ts`） | 30分ごと | お問い合わせと同じ Resend で、`CONTACT_TO_EMAIL` にメールを送る。直ったときも送る |
| GitHub Actions の「サイトの確認」（`.github/workflows/site-check.yml`、`scripts/site-check.mjs`） | 不定期 | issue を開いてオーナーを担当者にする（GitHub からメールが届く）。直ると自動で閉じる |

GitHub の定期実行は30分ごとの設定でも何時間も飛ばされるため（2026-12-26 確認）、主に使うのは Cloudflare 側。GitHub 側は、Cloudflare ごと止まったときのために残す。

- 見るもの: トップページ、遊ぶページ、オンライン対戦のデータベース、遊ばれた数、バックアップ。
- 30秒おきに3回続けて失敗したら知らせる。止まっている間に知らせるのは1回だけ（Cloudflare 側は KV の `site-alert` に記録する）。
- 公開リポジトリでは、60日間リポジトリに動きがないと定期実行が止まる。止まったら Actions の画面で有効に戻す。
- GitHub 側の通知のテスト: Actions →「サイトの確認」→ Run workflow で「通知のテスト」にチェックを入れる。

## リクエスト数を減らす決まり

- サイト内リンクは `next/link` を直接使わず `components/AppLink.tsx` を使う。画面に入ったリンクを全部先読みせず、カーソルを乗せた・押したリンクだけ先読みする。
- 画像は縮小せず静的ファイルとして直接出す（`next.config.ts` の `images.unoptimized`）。`/_next/image` を通すと Worker のリクエストに数えられる。大きな画像は、先に適切な大きさへ縮めてから置く。

## 存在しない URL（404）

- URL ごとに 404 ページを組み立てると CPU 時間が 27〜336ms かかっていたため、入口で見分けて作り置きの `/page-not-found`（英語は `/en/page-not-found`）を 404 として返す。API と古い静的ファイルは文字だけの 404。
- サイトにある URL の一覧は `npm run cf:build` の最後に `scripts/cf-known-routes.ts` が Next.js の出力から作る。**ページや API を足しても手での追加は不要**。
- `generateStaticParams` を使うページは、ビルド時に作った URL だけが「ある」扱いになる。ビルド後に増える URL を出すページでは `generateStaticParams` を使わない。

## 本番かどうか

- Vercel: `VERCEL_ENV=production`
- Cloudflare: 本番のデプロイコマンドで `SITE_ENV=production` を付けて組み立てる
- 本番でないとき（仮の URL・プレビュー）は「ルール→遊ぶ」のクリック計測を止める
- アクセス解析: Vercel では `@vercel/analytics`。Cloudflare ではゾーン（bodopa.com）側の Web Analytics（Automatic setup、コード不要）。数え方が違うので、切り替え前後の数字はそのまま比べない

## コマンド

```bash
npm run cf:build     # OpenNext で組み立てる（next build を含む）
# 手元の wrangler dev で共有用の画像（opengraph-image）も見るときは、続けて: npx opennextjs-cloudflare populateCache local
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

## ドメインの設定

| 項目 | 設定 |
|---|---|
| `bodopa.com` | Worker `board-playground` の Custom Domain（DNS の行は Cloudflare が自動で管理） |
| `http` → `https` | SSL/TLS → Edge Certificates の「Always Use HTTPS」をオン |
| `www.bodopa.com` | Vercel への CNAME のまま。Vercel が 301 で bodopa.com に転送する。**Vercel を止める前に Cloudflare の転送へ移す** |

### Vercel に戻すとき

1. Worker `board-playground` の設定から Custom Domain `bodopa.com` を外す
2. DNS に次の行を入れ直す: `bodopa.com` / CNAME / `8ae5c8bb5830ee6a.vercel-dns-017.com` / DNS only / TTL Auto

手で入れた DNS の行が残っていると Custom Domain は追加できない（エラー 100117）。切り替えるときは先に行を消す。

## 無料プランの上限（2026-12-25 確認）

| 項目 | 上限 | 当時の値 |
|---|---|---|
| Worker の大きさ（圧縮前） | 64 MiB | 約 11 MB |
| 静的ファイルの数 | 20,000 個 | 約 900 個 |
| 静的ファイル1個の大きさ | 25 MiB | 5 MB を超えるものなし |
| リクエスト数 | 1日 100,000 回（静的ファイルは数えない） | 約 2,300 回（動作確認の分を含む） |
| **CPU 時間** | **1リクエスト 10ms** | ビルド時に作ったページは数 ms。開くたびに作っていた `/`・`/ranking`・`/news` は約 70〜390ms だったため、ビルド時に作る形へ変更 |

- CPU 時間を続けて超えると、エラー 1102 で表示できなくなることがある。確認時点でエラーは 0 件。
- 新しいページもビルド時に作る（`npm run build` の一覧で `○` か `●`。`ƒ` は開くたびに作る）。
- 上限の正は公式: https://developers.cloudflare.com/workers/platform/limits/
