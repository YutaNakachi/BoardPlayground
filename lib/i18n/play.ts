// Translate built-in labels only. Player-entered names stay unchanged.
const labels: Record<string, string> = {
  姫: "Princess", 殿: "Lord", 坊主: "Monk", 桜: "Cherry", 藤: "Wisteria",
  梅: "Plum", 松: "Pine", 竹: "Bamboo", 鶴: "Crane", 月: "Moon", 雪: "Snow",
  キング: "King", スパイ: "Spy", 市民: "Citizen", キング側: "King", スパイ側: "Spy",
  ピンク: "Pink", ブルー: "Blue", グリーン: "Green", イエロー: "Yellow",
  あなた: "You", プレイヤー1: "Player 1", プレイヤー2: "Player 2",
  初級: "Easy", 中級: "Normal", 上級: "Hard",
  先手: "First", 後手: "Second", 攻め側: "Attackers", 守り側: "Defenders",
  "攻め側（先手）": "Attack first", "守り側（後手）": "Defend second",
  再戦の攻め側: "Attackers next game",
  もう一度: "Play again", 再戦を開始: "Start rematch", 準備を取り消す: "Cancel ready",
  準備OK: "Ready", "再戦準備中…": "Preparing rematch…", "退出中…": "Leaving…",
  "準備状態を保存中…": "Saving…", ホストの開始を待っています: "Waiting for the host",
  "最後の石が自分のゴールに入ったので、もう一度": "Extra turn!",
  向かいの石を取りました: "Captured the opposite stones",
  "王が四隅の脱出マスに到達しました。": "The king escaped to a corner.",
  "王が捕獲されました。": "The king was captured.",
  "次の手番の側に動かせる駒がありませんでした。": "No legal moves left for the next player.",
  "200手に達しました。": "Move limit reached (200).",
  "取った駒の差が5枚以上になりました。": "A player took a five-piece lead.",
  "300手に達した時点の、取った駒の枚数で決着しました。": "After 300 moves, captures decide the result.",
};

export function englishLabel(label: string) {
  return labels[label] ?? label.replace(/^参加者の準備：(\d+\/\d+)人$/, "Ready: $1");
}

export function englishRoomError(message: string) {
  if (/席がなくなりました/.test(message)) return "Your seat is no longer available. Please rejoin.";
  if (/部屋の状態が変わりました/.test(message)) return "Room updated. Check the available seats.";
  if (/プレイヤー名|名前/.test(message)) return "Enter a valid player name.";
  if (/満員|定員/.test(message)) return "This room is full.";
  if (/コード|部屋が見つかりません/.test(message)) return "Room not found. Check the code.";
  if (/開始済|対戦中|開始されて/.test(message)) return "The game has already started.";
  if (/無効|期限|認証/.test(message)) return "Session expired. Please rejoin the room.";
  if (/レート|時間を|リクエストが多/.test(message)) return "Please wait and try again.";
  if (/手番/.test(message)) return "Wait for your turn.";
  if (/移動|不正な手|置け/.test(message)) return "That move is not allowed.";
  return "Room action failed. Check your connection and try again.";
}
