/**
 * 麻雀ソリティアの牌の絵柄（SVG）。種類の名前（竹1〜6・丸1〜6・字1〜6）から描く。
 * ロジック側は名前だけを見るので、ここは見た目だけ。
 */

const DOT_POS: Record<number, [number, number][]> = {
  1: [[15, 20]],
  2: [
    [15, 11],
    [15, 29],
  ],
  3: [
    [8, 9],
    [15, 20],
    [22, 31],
  ],
  4: [
    [9, 12],
    [21, 12],
    [9, 28],
    [21, 28],
  ],
  5: [
    [8.5, 10],
    [21.5, 10],
    [15, 20],
    [8.5, 30],
    [21.5, 30],
  ],
  6: [
    [9, 9],
    [21, 9],
    [9, 20],
    [21, 20],
    [9, 31],
    [21, 31],
  ],
};

/** 竹の棒の左上座標（幅4・高さ12） */
const STICK_POS: Record<number, [number, number][]> = {
  2: [
    [13, 6],
    [13, 22],
  ],
  3: [
    [13, 6],
    [7, 22],
    [19, 22],
  ],
  4: [
    [7, 6],
    [19, 6],
    [7, 22],
    [19, 22],
  ],
  5: [
    [6, 5],
    [20, 5],
    [13, 14],
    [6, 23],
    [20, 23],
  ],
  6: [
    [4, 6],
    [13, 6],
    [22, 6],
    [4, 22],
    [13, 22],
    [22, 22],
  ],
};

const HONOR: Record<number, { ch: string; color: string }> = {
  1: { ch: "東", color: "#1e3a8a" },
  2: { ch: "南", color: "#1e3a8a" },
  3: { ch: "西", color: "#1e3a8a" },
  4: { ch: "北", color: "#1e3a8a" },
  5: { ch: "中", color: "#be123c" },
  6: { ch: "發", color: "#047857" },
};

/** 読み上げ用の名前 */
export function mahjongTileName(type: string, en = false): string {
  const n = Number(type.slice(1));
  if (en) {
    if (type.startsWith("字")) return ["East", "South", "West", "North", "Red Dragon", "Green Dragon"][n - 1] ?? type;
    return `${n} of ${type.startsWith("竹") ? "Bamboo" : "Dots"}`;
  }
  if (type.startsWith("字")) return HONOR[n]?.ch ?? type;
  if (type.startsWith("竹")) return `竹の${n}`;
  return `丸の${n}`;
}

function Dot({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={1.6} />
      <circle cx={x} cy={y} r={r * 0.45} fill={color} />
    </g>
  );
}

function Stick({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g>
      <rect x={x} y={y} width={4} height={12} rx={1.6} fill={color} />
      <rect x={x - 0.4} y={y + 5.3} width={4.8} height={1.4} rx={0.6} fill="#064e3b" />
      <line x1={x + 2} y1={y + 1.2} x2={x + 2} y2={y + 10.8} stroke="rgba(255,255,255,0.45)" strokeWidth={0.7} />
    </g>
  );
}

const DOT_COLORS = ["#1d4ed8", "#be123c", "#047857"];

export function MahjongTileArt({ type }: { type: string }) {
  const suit = type.slice(0, 1);
  const n = Number(type.slice(1));
  let art: React.ReactNode = null;
  if (suit === "丸") {
    const r = n === 1 ? 8.5 : n >= 5 ? 4 : 4.6;
    art = (DOT_POS[n] ?? []).map(([x, y], i) => (
      <Dot key={i} x={x} y={y} r={r} color={n === 1 ? "#be123c" : DOT_COLORS[i % 3]} />
    ));
  } else if (suit === "竹") {
    if (n === 1) {
      art = (
        <g>
          <rect x={12} y={5} width={6} height={30} rx={2.4} fill="#059669" />
          <rect x={11.4} y={13} width={7.2} height={1.8} rx={0.8} fill="#064e3b" />
          <rect x={11.4} y={25} width={7.2} height={1.8} rx={0.8} fill="#064e3b" />
          <circle cx={15} cy={20} r={2.2} fill="#be123c" />
        </g>
      );
    } else {
      art = (STICK_POS[n] ?? []).map(([x, y], i) => (
        <Stick key={i} x={x} y={y} color={n === 5 && i === 2 ? "#be123c" : "#059669"} />
      ));
    }
  } else {
    const h = HONOR[n];
    art = (
      <text
        x={15}
        y={21}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={21}
        fontWeight={900}
        fontFamily="'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP',serif"
        fill={h?.color ?? "#111"}
      >
        {h?.ch ?? type}
      </text>
    );
  }
  return (
    <svg viewBox="0 0 30 40" className="h-full w-full" aria-hidden>
      {art}
    </svg>
  );
}
