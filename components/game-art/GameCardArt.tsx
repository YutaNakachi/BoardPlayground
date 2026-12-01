import Image, { type StaticImageData } from "next/image";
import miniShogiCover from "@/public/games/mini-shogi/catalog-cover.webp";
import ludoCover from "@/public/games/ludo/catalog-cover.webp";
import overheatChickenCover from "@/public/games/overheat-chicken/catalog-cover.webp";
import kingAndSpyCover from "@/public/games/king-and-spy/catalog-cover.webp";
import dejarikCover from "@/public/games/dejarik/catalog-cover.webp";
import foxHoundsCover from "@/public/games/fox-hounds/catalog-cover.webp";
import senkaiSenkiCover from "@/public/games/senkai-senki/catalog-cover.webp";
import nebulaLinkCover from "@/public/games/nebula-link/catalog-cover.webp";
import hexCover from "@/public/games/hex/catalog-cover.webp";
import nimCover from "@/public/games/nim/catalog-cover.webp";
import dotsAndBoxesCover from "@/public/games/dots-and-boxes/catalog-cover.webp";
import gravityFourCover from "@/public/games/gravity-four/catalog-cover.webp";
import ticTacToeCover from "@/public/games/tic-tac-toe/catalog-cover.webp";
import nineMensMorrisCover from "@/public/games/nine-mens-morris/catalog-cover.webp";
import checkersCover from "@/public/games/checkers/catalog-cover.webp";
import gomokuCover from "@/public/games/gomoku/catalog-cover.webp";
import mancalaCover from "@/public/games/mancala/catalog-cover.webp";
import reversiCover from "@/public/games/reversi/catalog-cover.webp";
import slidePuzzleCover from "@/public/games/slide-puzzle/catalog-cover.webp";
import hasamiShogiCover from "@/public/games/hasami-shogi/catalog-cover.webp";
import brandubhCover from "@/public/games/brandubh/catalog-cover.webp";
import type { ReactNode } from "react";
import type { GameMeta } from "@/lib/games";

type Props = { game: GameMeta };

function ArtFrame({
  children,
  gradient,
}: {
  children: ReactNode;
  gradient: string;
}) {
  return (
    <div
      className="relative aspect-[12/5] overflow-hidden"
      style={{ background: gradient }}
      aria-hidden
    >
      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-4">
        {children}
      </div>
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface-raised via-surface-raised/20 to-transparent"
      />
    </div>
  );
}

function BrandubhPreview() {
  return (
    <svg viewBox="0 0 70 70" className="h-full w-auto">
      <rect width="70" height="70" rx="2" className="fill-surface-overlay" />
      {Array.from({ length: 6 }, (_, index) => {
        const line = (index + 1) * 10;
        return (
          <path key={line} d={`M${line} 0 v70 M0 ${line} h70`} className="stroke-fg-subtle/50" strokeWidth=".5" />
        );
      })}
      <path d="M0 0 h10 v10 H0z M60 0 h10 v10 H60z M0 60 h10 v10 H0z M60 60 h10 v10 H60z M30 30 h10 v10 H30z" className="fill-fg-subtle/30" />
      {[3, 10, 21, 22, 26, 27, 38, 45, 17, 23, 25, 31, 24].map((index, order) => (
        <circle key={index} cx={(index % 7) * 10 + 5} cy={Math.floor(index / 7) * 10 + 5}
          r={index === 24 ? 4 : 3} className={index === 24 ? "fill-fg" : order < 8 ? "fill-accent" : "fill-sky-400"} />
      ))}
    </svg>
  );
}

function DominoPreview() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="12" fill="#0f172a" />
      <rect x="28" y="40" width="28" height="40" rx="4" fill="#f8fafc" stroke="#cbd5e1" />
      <rect x="64" y="40" width="28" height="40" rx="4" fill="#f8fafc" stroke="#cbd5e1" />
      <circle cx="42" cy="52" r="3" fill="#1e293b" />
      <circle cx="42" cy="68" r="3" fill="#1e293b" />
      <circle cx="78" cy="60" r="3" fill="#1e293b" />
    </svg>
  );
}

function ChineseCheckersPreview() {
  const dots = [
    [60, 20],
    [45, 35],
    [60, 35],
    [75, 35],
    [30, 50],
    [45, 50],
    [60, 50],
    [75, 50],
    [90, 50],
    [60, 65],
    [45, 80],
    [60, 80],
    [75, 80],
    [60, 95],
  ];
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="12" fill="#312e81" />
      {dots.map(([cx, cy], index) => (
        <circle
          key={index}
          cx={cx}
          cy={cy}
          r={index % 3 === 0 ? 5 : 4}
          fill={index % 3 === 0 ? "#a5b4fc" : "#6366f1"}
        />
      ))}
    </svg>
  );
}

function BackgammonPreview() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="10" fill="#7c2d12" />
      <polygon points="10,60 30,20 30,100" fill="#451a03" />
      <polygon points="110,60 90,20 90,100" fill="#451a03" />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={20 + i * 8} cy={45} r="4" fill="#f8fafc" />
      ))}
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={100 - i * 8} cy={75} r="4" fill="#1e293b" />
      ))}
    </svg>
  );
}

function ChessPreview() {
  const pieces: Record<string, string> = {
    "0,4": "♚",
    "1,3": "♟",
    "6,3": "♙",
    "7,4": "♔",
  };
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="10" fill="#14532d" />
      {Array.from({ length: 64 }, (_, index) => {
        const row = Math.floor(index / 8);
        const col = index % 8;
        const x = 12 + col * 12;
        const y = 12 + row * 12;
        const key = `${row},${col}`;
        return (
          <g key={index}>
            <rect
              x={x}
              y={y}
              width="11"
              height="11"
              fill={(row + col) % 2 === 0 ? "#166534" : "#15803d"}
            />
            {pieces[key] ? (
              <text x={x + 5.5} y={y + 9} textAnchor="middle" fontSize="8" fill="#f8fafc">
                {pieces[key]}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function ShogiPreview() {
  const pieceLabel: Record<string, string> = {
    "0,8": "香",
    "0,7": "桂",
    "0,6": "銀",
    "0,5": "金",
    "0,4": "玉",
    "0,3": "金",
    "0,2": "銀",
    "0,1": "桂",
    "0,0": "香",
    "1,1": "角",
    "1,7": "飛",
    "2,0": "歩",
    "2,2": "歩",
    "2,4": "歩",
    "2,6": "歩",
    "2,8": "歩",
    "6,0": "歩",
    "6,2": "歩",
    "6,4": "歩",
    "6,6": "歩",
    "6,8": "歩",
    "7,1": "飛",
    "7,7": "角",
    "8,8": "香",
    "8,7": "桂",
    "8,6": "銀",
    "8,5": "金",
    "8,4": "玉",
    "8,3": "金",
    "8,2": "銀",
    "8,1": "桂",
    "8,0": "香",
  };
  const pieceColor: Record<string, string> = {
    "0": "#1e293b",
    "8": "#7f1d1d",
  };

  const cell = 11.5;
  const pad = 8;

  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="10" fill="#78350f" />
      <rect
        x={pad - 1}
        y={pad - 1}
        width={cell * 9 + 2}
        height={cell * 9 + 2}
        rx="4"
        fill="#fde68a"
        stroke="#b45309"
        strokeWidth="0.8"
      />
      {Array.from({ length: 81 }, (_, index) => {
        const row = Math.floor(index / 9);
        const col = index % 9;
        const x = pad + col * cell;
        const y = pad + row * cell;
        const key = `${row},${col}`;
        const label = pieceLabel[key];
        const color = pieceColor[String(row)] ?? "#1e293b";
        return (
          <g key={index}>
            <rect x={x} y={y} width={cell} height={cell} fill="#fef3c7" stroke="#d97706" strokeWidth="0.25" />
            {label ? (
              <text
                x={x + cell / 2}
                y={y + cell / 2 + 0.5}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={row === 8 ? "4.8" : "5.2"}
                fill={color}
                fontWeight="700"
                transform={row === 8 ? `rotate(180 ${x + cell / 2} ${y + cell / 2})` : undefined}
              >
                {label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function KlondikePreview() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="12" fill="#1e3a5f" />
      {[0, 1, 2, 3].map((col) => (
        <rect
          key={col}
          x={16 + col * 22}
          y={50}
          width="18"
          height="26"
          rx="3"
          fill={col === 0 ? "#f8fafc" : "#334155"}
          stroke="#94a3b8"
        />
      ))}
      <rect x="82" y="20" width="18" height="26" rx="3" fill="#f8fafc" stroke="#94a3b8" />
    </svg>
  );
}

function SpiderPreview() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="12" fill="#134e4a" />
      {Array.from({ length: 8 }, (_, col) => (
        <g key={col}>
          {[0, 1, 2].map((row) => (
            <rect
              key={row}
              x={10 + col * 13}
              y={30 + row * 10}
              width="11"
              height="16"
              rx="2"
              fill={row === 2 ? "#f8fafc" : "#334155"}
              stroke="#5eead4"
              strokeWidth="0.5"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

function MahjongPreview() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full max-h-24 max-w-24 drop-shadow-lg">
      <rect width="120" height="120" rx="12" fill="#0f172a" />
      {[
        [30, 40],
        [50, 35],
        [70, 40],
        [40, 60],
        [60, 65],
      ].map(([x, y], index) => (
        <rect
          key={index}
          x={x}
          y={y}
          width="18"
          height="24"
          rx="3"
          fill="#f8fafc"
          stroke="#94a3b8"
          transform={`rotate(${index % 2 === 0 ? -8 : 8} ${x + 9} ${y + 12})`}
        />
      ))}
    </svg>
  );
}

function HasamiShogiPreview() {
  return (
    <svg viewBox="0 0 90 90" className="h-full w-auto">
      <rect width="90" height="90" rx="2" className="fill-surface-overlay" />
      {Array.from({ length: 8 }, (_, index) => {
        const line = (index + 1) * 10;
        return (
          <path key={line} d={`M${line} 0 v90 M0 ${line} h90`} className="stroke-fg-subtle/50" strokeWidth=".5" />
        );
      })}
      {Array.from({ length: 9 }, (_, index) => (
        <g key={index}>
          <rect x={index * 10 + 2} y="2" width="6" height="6" rx="1" className="fill-sky-400" />
          <rect x={index * 10 + 2} y="82" width="6" height="6" rx="1" className="fill-accent" />
        </g>
      ))}
    </svg>
  );
}

const PREVIEWS: Record<string, () => ReactNode> = {
  "hasami-shogi": HasamiShogiPreview,
  dominoes: DominoPreview,
  "chinese-checkers": ChineseCheckersPreview,
  backgammon: BackgammonPreview,
  brandubh: BrandubhPreview,
  chess: ChessPreview,
  shogi: ShogiPreview,
  klondike: KlondikePreview,
  spider: SpiderPreview,
  "mahjong-solitaire": MahjongPreview,
};

function bannerGradient(game: GameMeta): string {
  const hues =
    game.origin === "original" ? [230, 250, 265] : [28, 195, 175, 340, 210];
  let hash = 0;
  for (const ch of game.slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = hues[hash % hues.length];
  return `linear-gradient(135deg, hsl(${hue} 55% 22%), #0a0e14 72%, #141c28)`;
}

const CATALOG_COVERS: Partial<Record<string, StaticImageData>> = {
  "mini-shogi": miniShogiCover,
  "ludo": ludoCover,
  "overheat-chicken": overheatChickenCover,
  "king-and-spy": kingAndSpyCover,
  "dejarik": dejarikCover,
  "fox-hounds": foxHoundsCover,
  "senkai-senki": senkaiSenkiCover,
  "nebula-link": nebulaLinkCover,
  "hex": hexCover,
  "nim": nimCover,
  "dots-and-boxes": dotsAndBoxesCover,
  "gravity-four": gravityFourCover,
  "tic-tac-toe": ticTacToeCover,
  "nine-mens-morris": nineMensMorrisCover,
  "checkers": checkersCover,
  "gomoku": gomokuCover,
  "mancala": mancalaCover,
  reversi: reversiCover,
  "slide-puzzle": slidePuzzleCover,
  "hasami-shogi": hasamiShogiCover,
  brandubh: brandubhCover,
};

export function GameCardArt({ game }: Props) {
  const cover = CATALOG_COVERS[game.slug];
  const Preview = PREVIEWS[game.slug];
  const showFullBoard = game.slug === "hasami-shogi" || game.slug === "brandubh";

  return (
    <ArtFrame gradient={bannerGradient(game)}>
      {cover ? (
        <Image
          src={cover}
          alt=""
          fill
          sizes="(min-width: 1920px) 16vw, (min-width: 1680px) 20vw, (min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className={showFullBoard ? "bg-surface-base object-contain" : "object-cover object-[center_61%]"}
        />
      ) : Preview ? <Preview /> : null}
    </ArtFrame>
  );
}
