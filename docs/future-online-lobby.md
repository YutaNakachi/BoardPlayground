# 将来構想: 常設オンラインロビー

**ステータス: 一部実装（再戦・再接続・在席表示・堅牢化まで）／ロビー化は未実装**  
**記録日: 2026-09-22 / 更新: 2026-12-01**

## やりたいこと

部屋を一度作ったら、明示的に退出するかブラウザを閉じるまで（閉じた後も再接続可能なら尚よし）、**同じメンバー同士で何度でもオンライン対戦を楽しめる**体験。

- 今の「1部屋 = 1ゲーム」から、**常設ロビー + 対局セッション**へ拡張するイメージ
- ブラウザ（Web アプリ）だけで提供。ネイティブアプリは不要
- サーバー側（Supabase + API）に部屋状態の正本を持つ（P2P 単体は採用しない）

## 現状（2026-12 時点）

| 項目 | 現状 |
|------|------|
| 対応ゲーム | `ONLINE_GAME_SLUGS`（`lib/online/types.ts`）。手札秘匿の対象は `lib/online/secret-games.ts` の `ONLINE_SECRET_GAME_SLUGS` |
| 人数 | 2 人、または一部ゲームでホスト指定の 2〜4 人、`number-read` は最大5人（`rooms.max_players`）。待機中のホストは着席中の席を保てる範囲で変更可能。人数変更を含むコードの公開前に `016_room_resize.sql` を適用する |
| 部屋の寿命 | 24 時間。参加・開始・着手のたびに **24 時間後まで延長**。期限切れは全 API で 410 |
| 掃除 | `cleanup_expired_rooms()`（010）を pg_cron で毎時17分に実行（014）。期限切れから1時間経った部屋と古いレート制限の記録を削除 |
| ゲーム | 部屋作成時に **slug 固定** |
| 同期 | 正本は API（`GET /api/rooms/[id]`）。Realtime の通知とブロードキャストは再取得の合図に使う。対局IDが変わったら版番号を初期化し、以前の局の応答は破棄する。定期確認は取りこぼしの保険（`lib/online/poll-interval.ts`。接続中 5 秒、別タブ・放置時 30 秒）。タブ復帰・回線復帰で再取得。別のタブを見ている間に手番・全員参加・終局があれば、タブの題名で知らせる |
| 認証 | 作成・参加時に**プレイヤートークン**を発行（本人にだけ返す。DB は SHA-256 のみ）。move / start / options は `x-player-token` で席を特定。GET は他人の `playerId` を返さず `hostSeat` / `mySeat` / `isMe` を返す |
| DB 権限 | `rooms` / `room_players` は anon から読めない（010）。`room_state` だけ Realtime 用に anon SELECT |
| 書き込み | 着手・開始は RPC（`room_commit_move` / `room_start_game`）で状態・手札・ステータスを 1 トランザクション。開始は「待機中・終局後のみ」の条件付き更新で二重開始なし |
| レート制限 | create / join / move / start / options を IP ハッシュ単位で制限（`api_rate_limit_hit`） |
| 再接続 | トークンを `localStorage`（`bp_room_tokens`、部屋単位・3 日）に保存。`?room=CODE` を開くと同じ席へ戻る（別タブ・リロード可）。**別ブラウザ・別端末からは同じ席に戻れない** |
| 在席 | 端末がオンラインで購読が有効なときに、Realtime Presence で自分の在席を確認する。ほかの参加者が5秒以上いなければ接続を確認できない旨を表示する。 |
| 招待 | 待機画面に招待リンク（`/play/{slug}?room=CODE`）のコピー・共有。[招待と復帰の仕様・検証項目](online-invite-review.md) |
| 観戦 | 公開盤面のゲームでホストが待機画面から観戦リンク（`/play/{slug}?watch=CODE`）を共有できる。観戦者は席を取らず、着手や設定変更は参加者に限る |
| 終了後 | 参加者全員が「準備OK」を押すと、ホストが同じ部屋・同じゲームで再戦を開始できる（011）。開始前は準備を取り消せる。別ゲームへの切り替えは未対応 |
| 投了・途中終了 | 投了は2人戦限定。2〜5人戦で同じ参加者の不在と盤面の停止が3分続くと、残った参加者が勝敗なしで終了できる。画面で在席、APIで最終更新からの経過時間と対局IDを確認する。 |
| 退出 | 待機中・終局後に退出できる（012）。ホスト退出時は参加の早いプレイヤーに引き継ぎ、全員退出すると部屋を閉じる |

関連コード: `hooks/useOnlineRoom.ts`, `app/api/rooms/`, `lib/online/`, `supabase/migrations/002_rooms.sql`, `supabase/migrations/010_online_hardening.sql`

再戦の準備状態は対局ごとの識別子と一緒に保存し、開始時にリセットします。終局後に退出者が出た部屋はロビーに戻り、空席に別の参加者を迎えられます。デプロイ前に `010_online_hardening.sql`、`011_online_rematch_ready.sql`、`012_online_room_leave.sql`、`013_monotonic_room_version.sql`、`014_schedule_room_cleanup.sql` の順で適用します（本番は 2026-12-01 に適用済み）。

### 期限切れ部屋の定期削除

`014_schedule_room_cleanup.sql` で pg_cron を有効にし、ジョブ `cleanup-expired-rooms`（毎時17分）を登録済み。
実行履歴は `select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'cleanup-expired-rooms') order by start_time desc limit 5;` で確認できる。

## 設計の要点（残り）

### 1. ロビーと対局を分ける

```
Lobby（常設）
  ├ メンバー一覧（在席表示）
  └ GameSession（1局）→ 終了 → ロビーに戻る → 再戦 or 別ゲーム
```

- 部屋は `lobby`、各対局は `session` として切り替え
- 現状の `rooms.game_slug` 固定は、ロビー化時に見直しが必要

### 2. 退出・ホスト移譲

- 待機中に切断したままの席を外す（Presence と組み合わせ）

### 3. 別端末での再開

- 現状はトークンを持つブラウザだけが同じ席に戻れる（なりすまし防止のため）
- 別端末で再開したい場合は「引き継ぎコード」など本人確認の仕組みが別途必要

### 4. ブラウザ制約（許容する挙動）

| 制約 | 対応方針 |
|------|----------|
| タブ閉じる | リアルタイム通知は止まる。復帰時に再接続（実装済み） |
| モバイルスリープ | WebSocket 切断あり → 復帰時に再取得（実装済み） |
| 同時接続数 | Supabase Realtime の上限・料金を確認 |
| 不正手 | サーバー側で合法手検証（`move` API の `applyMove`） |

## 実装フェーズ

1. ~~**再戦**~~ — 同一部屋・同一ゲームで終局 → 再開始（実装済み）
2. ~~**再接続**~~ — トークン永続化、`?room=` からの復帰（実装済み）
3. **プレゼンス** — 接続切れ表示、待機中・終局後の退出とホスト移譲は実装済み。待機画面の在席表示は未実装
4. **ロビー化** — ゲーム選択・複数セッション、部屋 TTL の見直し（未実装）

## やらないこと（この構想では）

- WebRTC P2P 単体での同期
- ユーザー登録・フレンドリスト（初期は部屋コード・招待リンク共有のまま）

## 参照

- オンライン対戦の現行 API: `app/api/rooms/`
- クライアント hook: `hooks/useOnlineRoom.ts`
- DB スキーマ: `supabase/migrations/002_rooms.sql`, `supabase/migrations/010_online_hardening.sql`
