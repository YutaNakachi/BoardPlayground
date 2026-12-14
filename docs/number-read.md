# 平均の裏側（仮） / Read the Room

企画第3案。オリジナル。日本語版と英語版を `number-read` で2026-12-14 に掲載。実装後のルールは [日本語](../games/number-read/rules.md)・[English](../games/number-read/rules.en.md) を参照。

**「大きい札を出したよ」。そう言った相手が、いま狙っているのは20かもしれない。**

## どんな勝負か

最初に場に出る数字のカードも1票。全員の秘密の数字とカードを合わせた平均の8割を狙う。予選では脱落者が出るたびに公開札が増える。決勝は2人で3枚のカードを使い、相手の宣言を信じるか、嘘を読むかで勝負する。

- 通常戦は5席。人間1〜5人、空席はCPU。1台で交代して遊ぶ。所要時間は試遊で測る。
- すぐに駆け引きを試したい人には決勝だけの「2人でブラフ戦」を用意する。人間2人または1人とCPU。
- 予選は2ライフで開始。決勝はライフをリセットして2勝先取。最初の試遊は決勝だけでよい。

## ずっと6票、ずっと平均の8割

プレイヤーは0〜100の整数を1つずつ選ぶ。各カードも1票。**的 ＝ 6票の平均 × 0.8**。的に近いほど強い。カードは平均に入るだけで、順位は人間とCPUの数字だけで決める。毎回、全員が確定するまで選択値と途中平均を隠す。

| 残り人数 | プレイヤーの票 | 公開札 | 伏せ札 | 読みどころ |
|---|---:|---:|---:|---|
| 5人 | 5 | 1 | 0 | 最初の1枚にみんながどれだけ反応するか |
| 4人 | 4 | 2 | 0 | 前の回より平均は上がるか下がるか |
| 3人 | 3 | 3 | 0 | 大きい札が重なっても小さい数を選ぶか |
| 決勝 | 2 | 2 | 2 | 相手が出した札と宣言が一致するか |

公開札は各回の開始時に30・50・70から等確率で引く。複数枚なら1枚ずつ独立に引き、同値も可。次の回には持ち越さない。抽選は数字の入力前に終える。

### 初手の1枚で何が変わる？

5人が10・20・30・35・45を選ぶと仮定して、公開札だけを変えてみる。

| 公開札 | 的（約） | 勝ち印 | ライフを失う人 |
|---|---:|---:|---:|
| 30 | 22.67 | 20 | 45 |
| 50 | 25.33 | 30 | 45 |
| 70 | 28.00 | 30 | 10 |

公開札は投票前から見える。70を見てみんなが高めに出すと読むか、逆に全員が警戒して下げると読むか。カードは全員に同じ情報を与え、投票後の抽選はしない。

## 予選の進行

1. 公開札と全員の残りライフを確認し、数字を秘密に入力する。前回の投票と的も見られる。
2. 一斉に開き、数直線に各票、平均、的を順に表示する。最も近い人にその回の勝ち印を付ける。同距離なら全員に付ける。
3. 最も遠い1人がライフを1失う。最下位が同距離なら、その中で今回を含む的との累積距離が大きい人が失う。累積距離まで同じなら該当者全員が1ずつ失う。
4. ライフ0で脱落。残り2人で決勝へ。例外的な同時脱落で残り1人ならその人が優勝、全員脱落ならその回の開始時に残っていた全員で引き分け。通常は6〜9回で決勝に入る。

決勝進出者のうち予選で勝ち印が多かった人は、決勝の初回だけ公開札2枚を見てから、どちらか1枚を選んで1回引き直せる。使うなら配札前に宣言し、新しい値は必ず採用。同数ならどちらも引き直せない。

## 決勝の1回

1. **公開**。予選の札をすべて戻し、毎回新たに中央に公開札を2枚置く。決勝だけ遊ぶときは引き直しなし。
2. **選択**。各自に小札（10・20・30のどれか）と大札（70・80・90のどれか）を1枚ずつ配る。値は独立に等確率。自分の2枚だけを見て、片方を伏せて出す。残りは今回使わない。2人とも毎回大小を選べる。
3. **宣言**。札を決めるときに「小さい札」か「大きい札」を選び、2人分を同時に公開する。各自、決勝を通じて1回だけ逆の宣言ができる。嘘を使っても、この時点では相手の画面の残数を減らさない。
4. **投票**。公開札、自分が出した札、相手の宣言を見て、各自0〜100を秘密に選ぶ。宣言後に札は変更できない。ウソを指摘するボタンは設けず、読みを数字で示す。
5. **答え合わせ**。数字と実際に出した札を全部開く。的に近い方が1勝。嘘そのものへの加点や罰はなく、使った権利だけがここで公開される。以後その人の宣言は自動で正直になる。未使用札は非公開のまま捨てる。
6. **決着**。同距離なら勝ちなし。引き分けでも使った嘘は戻らない。先に2勝した人が優勝。5回で決着しなければ勝ち数、次に決勝の累積距離の小ささで比べ、それでも同じなら引き分け。

## 1つの宣言を、どう読むか

公開札は30と70。あなたの伏せ札は20。相手は「大きい札」と宣言した。相手の投票はまだ見えない。あなたなら24と38のどちらを選ぶ？

答え合わせの比較では、相手の投票を30に固定する。実際の相手の札が90か10かで次のように変わる。

| 相手の札 | あなたの票 | 6票の平均（約） | 的（約） | 勝者 |
|---|---:|---:|---:|---|
| 90（正直） | 38 | 46.33 | 37.07 | あなた |
| 90（正直） | 24 | 44.00 | 35.20 | 相手 |
| 10（嘘） | 38 | 33.00 | 26.40 | 相手 |
| 10（嘘） | 24 | 30.67 | 24.53 | あなた |

自分の票も的を動かす。24と38は説明用の例で、入力はいつでも0〜100。正直に大札を出しても「ここで嘘を使うはず」と思わせれば相手を低い数字に誘える。

## 予想シミュレーター

自分の投票は直接入力、上下矢印、スライダーで調整。開閉式パネルでは相手の予想を前回の公開値（初回は50）から調整できる。平均・的・差・予想順位を即時に表示する。決勝では相手の宣言が正直な場合とブラフの場合を札ごとに比較できる。最適な数字の自動提案はしない。

## 暗算と情報漏れへの対策

- 相手の実際の札や未公開の入力値をヒントに使わない。数直線は本人が仮置きした予想を使って描く。
- 的は6票の合計 × 2/15。表示だけ小数第2位に丸め、判定と累積距離には `abs(15 × 選択値 − 2 × 6票の合計)` を使う。途中で平均を丸めない。
- 端末を渡すたびに、前の人の入力値・カード・宣言の選択・読み上げ文を消す。受け渡し画面は嘘の有無で変えない。確定前は選び直せる。確定後は戻れない。
- CPUは公開履歴と自分の札だけを使う。伏せ札と宣言は人間の宣言を見る前に固定。数字は宣言の同時公開後、人間の数字を見る前に固定。対戦相手ごとに、宣言を信じる頻度と嘘を使うタイミングを変える。
- 人間が全員脱落したときは、CPU同士の残りを即時集計して結果を見せる。再戦または決勝だけの練習を選べるようにする。

## 試遊で確かめること

- 決勝だけを10戦試し、信じる、嘘を読む、正直な宣言で裏をかく、の3通りが起こるか記録する。プレイヤーが初手で必ず嘘を使っていないかも見る。
- 予選で最下位回避だけが目的になったら、勝ち印の価値を見直す。試遊が長い場合は予選を1ライフに短縮して比較する。
- シミュレーターを使わない場合にも読み合いを楽しめるか確認する。嘘を使い切っても10〜30、70〜90のどの札かは分からない。
- 特集での入口は「数字で先を読む」。題名と検索文は試遊後に決める。

## English draft

**“I played a high card.” Would you believe them?**

Six votes count every round, including a face-up card from the very first round. Choose a whole number from 0 to 100 in secret. The target is 80% of the average of all six votes. Only players compete for the closest pick.

Start with five players and two lives each. CPU players can fill empty seats. In qualifying rounds, the player farthest from the target loses a life. Lose both and you are out. If players tie for farthest, the one with the greater total distance so far loses a life. If still tied, all players still tied for last lose a life. If only one player survives, they win. If nobody survives, the last round’s players draw. Before each vote, draw one face-up card for five players, two for four players or three for three players. Each card is equally likely to be 30, 50 or 70. Draw afresh each round. Repeats are allowed. When two players remain, start a fresh final.

Each closest player earns a mark during qualifying. The finalist with more marks may redraw either face-up card once before the first private deal. Equal marks give neither player a redraw.

In each round of the final, deal two fresh cards face up. Each player privately receives one low card (10, 20 or 30) and one high card (70, 80 or 90). Commit one face down and announce “Low” or “High”. **You may lie once in the entire final.** Both announcements appear together. Now pick your number. The two picks and four actual cards make up the six votes. Reveal everything and award one win to the closer player. A tie gives neither player a win. A spent bluff stays spent.

First to two wins takes the match. After five rounds, compare wins, then total distance in the final. If still tied, share the victory.

| 日本語 | English |
|---|---|
| 小さい札 / 大きい札 | Low / High |
| この札を伏せる | Play this card face down |
| ブラフを使う | Use my bluff |
| 宣言を公開 | Reveal claims |
| 数字を確定 | Lock in my number |
| 的までの差 | Distance to target |
