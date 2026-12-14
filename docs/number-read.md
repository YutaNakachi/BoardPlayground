# 平均の裏側（仮） / Read the Room

企画段階。slug 候補は `number-read`、系統はオリジナル。1〜6人で遊び、CPUを含めて4〜6席。約5分、全5ラウンド。初回は同じ端末で交代し、オンライン対戦は別途検討する。

## みんなが40を狙うなら、あなたは？

全員が0〜100の整数を1つずつ秘密に選ぶ。自分の数字も平均に入る。全員が決めたら、平均からその回の「目印」へ5分の1だけ寄せた位置が的になる。いちばん近い人が勝ち。

たとえば目印が0で、ほかの3人が全員40なら、自分も40を出すと全員同点。自分だけ30なら平均37.5、的は30でぴったり当たる。でも、みんながそこまで読んでいたら？

## 進行と得点

1. 目印は **0 → 100 → 0 → 100 → 50**。開始時に5回分を公開する。初回の的は平均の8割。2回目は同じ平均50でも的が60になる。後半で同じ目印が戻り、前の選択を読み直せる。
2. 人間は順番に数値を決める。確定後は入力値を消し、次の人が「受け取った」を押すまで入力欄を隠す。前の人の数字や今回の途中平均は出さない。人数が4人未満ならCPUを足して4席にする。
3. 一斉公開後、数直線に全員の数字、平均、的の順に印を付ける。最も近い人は2点。最短距離が同じ人が複数いれば各1点。全員同距離なら全員0点。同じ数字を選んでも失格にならない。
4. 前のラウンドの選択、的、勝者と累計点は全員に公開。5回の合計点が最大の人が優勝。同点なら単独で勝った回数が多い方、それも同じなら同率優勝。途中脱落なし。

## 設計と検証

- 的は `(4 × 合計 + 人数 × 目印) / (5 × 人数)`。表示は小数第2位まで、判定は `abs(5 × 人数 × 選択値 − 4 × 合計 − 人数 × 目印)` の整数で比較。0、100、同値、左右の等距離、端数を検証する。
- 2席で目印0なら異なる数字では常に小さい方が勝つ。目印100では逆になる。人数を補い、目印を切り替えて単純な端の選び合いを防ぐ。全員が目印を選び続ける引き分けがどの程度起きるか試遊で確認する。
- CPUは人間の入力前に選択を固定し、未公開情報を読まない。初回の予想平均は50。次回から同じ目印の直近の公開平均を使う。該当回がなければ50。平均付近を狙うタイプ、そこから的を計算するタイプ、全員がその的を狙うと読むタイプを混ぜる。各自±5程度の揺れを付け、整数に丸めて範囲内に収める。
- 例題は目印0で 20・40・60・80 なら平均50、的40、40が2点。30・40・40・90 なら40の2人が各1点。30・50・55・65 なら30と50が各1点。全員50なら全員0点。
- 375px幅では目印・ラウンド・合計点を上部に固定。数字キー、確定、受け渡し、結果の順に進む。点の重なりは番号と一覧で補う。演出を飛ばしても得点根拠が読めるようにする。
- 検索向け案「平均の裏側｜平均値を読む数字の心理戦・美人投票ゲーム」。特集の入口は「数字で先を読む」。英語名の候補は Read the Room と Outguess the Average。

## English rules draft

**If everyone aims for 40, what will you pick?** Secretly choose a whole number from 0 to 100. Everyone reveals together. Find the average, including your own pick. Move one fifth of the way from that average toward the round’s marker. Whoever lands closest to this target wins the round.

Play five rounds with markers **0, 100, 0, 100, 50**, in that order. With fewer than four people, CPU players fill the empty seats up to four. Pass the device between players without showing your pick. Everyone can see previous rounds.

With the marker at 0, suppose the other three players pick 40. Pick 30 and the average is 37.5. The target is exactly 30. What if someone else thinks of that too?

Score 2 points for a solo win or 1 point each for a tie for closest. If everyone is equally close, nobody scores. The highest total wins. Break ties by the number of solo wins, then share the victory.

| 日本語 | English |
|---|---|
| 目印 | Marker |
| 予想を確定 | Lock in my pick |
| 次の人に渡してください | Pass the device |
| 受け取った | I’m ready |
| みんなの平均 | Group average |
| 今回の的 | Target |
| 的までの差 | Distance |
