import Link from "@/components/AppLink";
import { NimPractice } from "./NimPractice";
import { Fragment, type ReactNode } from "react";
import { GameCardArt } from "@/components/game-art/GameCardArt";
import { CpuBadge } from "@/components/ui/Badge";
import { GameRulesOnlineBadge } from "@/components/GameRulesOnlineBadge";
import type { ArticleBlock, ArticleSection } from "@/lib/articles";
import { getGameBySlug } from "@/lib/games";
import { getPlayerTurnStyle, playerPieceClasses } from "@/lib/player-colors";
import {
  hexCenter,
  hexPolygonPoints,
  HEX_CELL_FILL,
  HEX_EDGE_CELL_FILL,
  HEX_GRID_STROKE,
  HEX_GRID_STROKE_WIDTH,
  HEX_STONE_COLORS,
} from "@/lib/play/hex";
import { FH_BOARD_LINES, FH_NODE_POS, FH_VIEW_BOX } from "@/lib/play/fox-hounds";
import { boardFrameClass } from "@/components/play/shared/board-ui";
import { HasamiShogiPiece } from "@/components/play/hasami-shogi/HasamiShogiPiece";
import { CardBack, CardFace, CardSlot, fanMarginTop } from "@/components/play/shared/PlayingCardView";

/** 文中の **太字** だけを解釈する */
export function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-bold text-fg">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

function CardDiagram({ columns, caption }: Extract<ArticleBlock, { type: "cards" }>) {
  return (
    <figure className="my-2 flex flex-col items-center gap-2 sm:flex-row sm:gap-5">
      <div className={boardFrameClass("felt", "flex w-full max-w-xs shrink-0 gap-2 p-3 sm:w-72")} role="img" aria-label={caption}>
        {columns.map((column, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col">
            {!column.length && <CardSlot label="K" />}
            {column.map((card, j) => (
              <div key={j} style={{ marginTop: j ? fanMarginTop(column[j - 1] === "?" ? 0.25 : 0.4) : 0 }}>
                {card === "?" ? <CardBack /> : (
                  <CardFace card={{ rank: card[0], suit: card[1], id: card.join("-") }} animate={false} />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      <figcaption className="text-sm leading-relaxed text-fg-muted">{caption}</figcaption>
    </figure>
  );
}

type BoardBlock = Extract<ArticleBlock, { type: "board" }>;

function MancalaDiagram({ cells, goals, caption }: Extract<BoardBlock, { look: "mancala" }>) {
  const hole = (count: number, player: 0 | 1, goal = false) => {
    const style = getPlayerTurnStyle(player);
    const shape = goal ? `row-span-2 text-lg ${style.label}` : "h-10 text-amber-50";
    return (
      <span className={`flex items-center justify-center rounded-full border bg-board-ink/70 font-semibold tabular-nums ${style.border} ${shape}`}>
        {count}
      </span>
    );
  };
  return (
    <div className={boardFrameClass("wood", "grid w-full max-w-xs shrink-0 grid-cols-8 gap-1 p-2 sm:w-72")} role="img" aria-label={caption}>
      {hole(goals[0], 1, true)}
      {cells.slice(0, 6).map((count, i) => <Fragment key={i}>{hole(count, 1)}</Fragment>)}
      {hole(goals[1], 0, true)}
      {cells.slice(6).map((count, i) => <Fragment key={i}>{hole(count, 0)}</Fragment>)}
    </div>
  );
}

function HexDiagram({ cells, size = 3, topEdge, caption }: Exclude<BoardBlock, { look: "mancala" }>) {
  const last = hexCenter(cells.length / size - 1, size - 1);
  return (
    <svg viewBox={`-1 -1.1 ${last.x + 2} ${last.y + 2.2}`} className="w-60 max-w-full shrink-0" role="img" aria-label={caption}>
      {[...cells].map((cell, i) => {
        const row = Math.floor(i / size);
        const col = i % size;
        const { x, y } = hexCenter(row, col);
        const stone = cell === "x" ? HEX_STONE_COLORS[0] : cell === "o" ? HEX_STONE_COLORS[1] : null;
        return (
          <g key={i}>
            <polygon
              points={hexPolygonPoints(row, col)}
              fill={topEdge && row === 0 ? HEX_EDGE_CELL_FILL.red : HEX_CELL_FILL}
              stroke={HEX_GRID_STROKE}
              strokeWidth={HEX_GRID_STROKE_WIDTH}
            />
            {stone && <circle cx={x} cy={y} r={0.68} fill={stone.fill} stroke={stone.stroke} strokeWidth={0.09} />}
            {cell === "*" && <text x={x} y={y + 0.4} textAnchor="middle" fontSize={1.1} className="fill-board-ink">★</text>}
          </g>
        );
      })}
    </svg>
  );
}

function HoundsDiagram({ cells, caption }: Exclude<BoardBlock, { look: "mancala" }>) {
  const { x, y, width, height } = FH_VIEW_BOX;
  return (
    <div className={boardFrameClass("space", "w-full max-w-xs shrink-0 p-2 sm:w-72")} role="img" aria-label={caption}>
      <svg viewBox={`${x} ${y} ${width} ${height}`} className="block h-auto w-full" aria-hidden>
        {FH_BOARD_LINES.map(([from, to]) => {
          const [a, b] = [FH_NODE_POS[from], FH_NODE_POS[to]];
          return <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={2} className="stroke-fg-subtle" />;
        })}
        {FH_NODE_POS.map((pos, i) => {
          const piece = cells[i] === "x" ? "🐕" : cells[i] === "o" ? "🐇" : null;
          return (
            <g key={i} transform={`translate(${pos.x} ${pos.y})`} textAnchor="middle" dominantBaseline="central">
              <circle
                r={piece ? 10 : 6.5}
                strokeWidth={1.4}
                className={`stroke-fg-muted ${cells[i] === "x" ? "fill-board-wood" : cells[i] === "o" ? "fill-emerald-800" : "fill-surface"}`}
              />
              {piece && <text fontSize={12} transform={cells[i] === "x" ? "scale(-1, 1)" : undefined}>{piece}</text>}
              {cells[i] === "*" && <text fontSize={11} className="fill-amber-300">★</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function MiniBoard(block: BoardBlock) {
  const { cells, caption, size = 3, look } = block;
  const grid = { gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` };
  return (
    <figure className="my-2 flex flex-col items-center gap-2 sm:flex-row sm:items-center sm:gap-5">
      {look === "mancala" ? (
        <MancalaDiagram {...block} />
      ) : look === "hex" ? (
        <HexDiagram {...block} />
      ) : look === "hounds" ? (
        <HoundsDiagram {...block} />
      ) : look === "checkers" ? (
        <div className={boardFrameClass("wood", "shrink-0 p-1.5")} role="img" aria-label={caption}>
          <div className="grid overflow-hidden rounded-md ring-1 ring-black/40" style={grid}>
            {[...cells].map((c, i) => {
              const dark = (Math.floor(i / size) + (i % size)) % 2 === 1;
              return (
                <span
                  key={i}
                  className={`flex h-8 w-8 items-center justify-center sm:h-9 sm:w-9 ${
                    dark
                      ? "bg-gradient-to-br from-emerald-900 to-emerald-950"
                      : "bg-gradient-to-br from-amber-100/90 to-amber-200/80"
                  }`}
                >
                  {c === "x" || c === "o" ? (
                    <span className={`h-[74%] w-[74%] rounded-full ${playerPieceClasses(c === "x" ? 0 : 1)}`} />
                  ) : c === "*" ? (
                    <span className="text-lg font-black leading-none text-amber-300">★</span>
                  ) : null}
                </span>
              );
            })}
          </div>
        </div>
      ) : look === "slots" ? (
        <div className={boardFrameClass("night", "shrink-0 p-1.5")} role="img" aria-label={caption}>
          <div className="grid gap-1" style={grid}>
            {[...cells].map((c, i) => (
              <span
                key={i}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-950/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.55)] sm:h-9 sm:w-9"
              >
                {c === "x" || c === "o" ? (
                  <span className={`h-[86%] w-[86%] rounded-full ${playerPieceClasses(c === "x" ? 0 : 1)}`} />
                ) : c === "*" ? (
                  <span className="text-lg font-black leading-none text-amber-300">★</span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      ) : look === "felt" ? (
        <div className={boardFrameClass("felt", "shrink-0 p-1.5")} role="img" aria-label={caption}>
          <div className="grid gap-px overflow-hidden rounded-md bg-emerald-950/90" style={grid}>
            {[...cells].map((c, i) => (
              <span
                key={i}
                className="flex h-8 w-8 items-center justify-center bg-gradient-to-br from-emerald-700/90 to-emerald-800/90 sm:h-9 sm:w-9"
              >
                {c === "x" || c === "o" ? (
                  <span className={`h-[80%] w-[80%] rounded-full ${playerPieceClasses(c === "x" ? 0 : 1)}`} />
                ) : c === "*" ? (
                  <span className="text-lg font-black leading-none text-amber-300">★</span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      ) : look === "shogi" ? (
        <div className={boardFrameClass("wood", "shrink-0 p-1.5")} role="img" aria-label={caption}>
          <div className="grid border-l border-t border-board-line" style={grid}>
            {[...cells].map((c, i) => (
              <span
                key={i}
                className="flex h-8 w-8 items-center justify-center border-b border-r border-board-line/70 bg-gradient-to-br from-board-kaya to-board-kaya-dark sm:h-9 sm:w-9"
              >
                {c === "x" || c === "o" ? (
                  <span className="relative h-[84%] w-[78%] drop-shadow-sm">
                    <HasamiShogiPiece player={c === "x" ? 0 : 1} />
                  </span>
                ) : c === "*" ? (
                  <span className="text-lg font-black leading-none text-accent-strong">★</span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      ) : look === "stones" ? (
        <div className={boardFrameClass("wood", "shrink-0 p-1.5")} role="img" aria-label={caption}>
          <div className="grid border-l border-t border-board-line" style={grid}>
            {[...cells].map((c, i) => (
              <span
                key={i}
                className="flex h-8 w-8 items-center justify-center border-b border-r border-board-line bg-gradient-to-br from-board-maple to-board-maple-dark sm:h-9 sm:w-9"
              >
                {c === "x" || c === "o" ? (
                  <span className={`h-[78%] w-[78%] rounded-full ${playerPieceClasses(c === "x" ? 0 : 1)}`} />
                ) : c === "*" ? (
                  <span className="text-lg font-black leading-none text-accent-strong">★</span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid shrink-0 gap-1 rounded-lg bg-surface-border p-1" style={grid} role="img" aria-label={caption}>
          {[...cells].map((c, i) => (
            <span
              key={i}
              className={`flex h-12 w-12 items-center justify-center rounded-md bg-surface-overlay font-display text-2xl font-black ${
                c === "x" ? "text-accent" : c === "o" ? "text-sky-300" : "text-fg-subtle"
              }`}
            >
              {c === "x" ? "×" : c === "o" ? "○" : c === "*" ? "★" : ""}
            </span>
          ))}
        </div>
      )}
      <figcaption className="text-sm leading-relaxed text-fg-muted">{caption}</figcaption>
    </figure>
  );
}

function GamePick({ slug, note }: { slug: string; note: string }) {
  const game = getGameBySlug(slug);
  if (!game) return null;
  return (
    <div className="overflow-hidden rounded-2xl border border-surface-border bg-surface-raised sm:grid sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
      <GameCardArt game={game} />
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-lg font-bold">{game.title}</h3>
          <span className="text-xs text-fg-muted">
            {game.players}人 · 約{game.durationMinutes}分
          </span>
          {game.cpu ? <CpuBadge /> : null}
          <GameRulesOnlineBadge slug={slug} />
        </div>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">{note}</p>
        <div className="mt-3 flex gap-2">
          <Link href={`/play/${slug}`} className="btn-primary btn-sm min-h-11 px-5">
            無料で遊ぶ
          </Link>
          <Link href={`/games/${slug}`} className="btn-secondary btn-sm min-h-11 px-4">
            ルール
          </Link>
        </div>
      </div>
    </div>
  );
}

/** 特集の冒頭に置く、場面別のおすすめをすぐ遊べるボタン */
export function QuickPlay({ picks }: { picks: { slug: string; scene: string }[] }) {
  const games = picks.flatMap((p) => {
    const game = getGameBySlug(p.slug);
    return game ? [{ ...p, title: game.title }] : [];
  });
  return (
    <div className="rounded-2xl border border-accent/40 bg-surface-raised px-4 py-3">
      <p className="text-sm leading-7 text-fg">迷ったら、まずはこの3つから。どれも登録なし・無料で、すぐに遊べます。</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {games.map((g) => (
          <li key={g.slug}>
            <Link href={`/play/${g.slug}`} className="btn-primary btn-sm min-h-11 w-full flex-col gap-0 px-3 py-1.5 leading-tight">
              <span className="text-xs font-normal opacity-90">{g.scene}</span>
              <span>{g.title}で遊ぶ</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 本文の途中に置く、遊ぶページへの短い誘導 */
export function PlayPrompt({ slug, text, label, query }: { slug: string; text: string; label: string; query?: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-accent/40 bg-surface-raised px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm leading-7 text-fg">{rich(text)}</p>
      <Link href={`/play/${slug}${query ? `?${query}` : ""}`} className="btn-primary btn-sm min-h-11 shrink-0 px-5">
        {label}
      </Link>
    </div>
  );
}

function Block({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case "nimPractice":
      return <NimPractice />;
    case "p":
      return <p className="leading-8 text-fg">{rich(block.text)}</p>;
    case "h3":
      return <h3 className="pt-2 text-lg font-bold">{block.text}</h3>;
    case "ul":
    case "ol": {
      const List = block.type === "ul" ? "ul" : "ol";
      return (
        <List className={`space-y-2 pl-6 leading-7 text-fg ${block.type === "ul" ? "list-disc" : "list-decimal"}`}>
          {block.items.map((item) => (
            <li key={item}>{rich(item)}</li>
          ))}
        </List>
      );
    }
    case "note":
      return (
        <p className="rounded-lg border border-surface-border bg-surface-overlay px-4 py-3 text-sm leading-7 text-fg-muted">
          {rich(block.text)}
        </p>
      );
    case "game":
      return <GamePick slug={block.slug} note={block.note} />;
    case "play":
      return <PlayPrompt slug={block.slug} text={block.text} label={block.label} query={block.query} />;
    case "board":
      return <MiniBoard {...block} />;
    case "cards":
      return <CardDiagram {...block} />;
    case "table":
      return (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[20rem] border-collapse text-sm">
            <thead>
              <tr>
                {block.head.map((h) => (
                  <th key={h} className="border-b border-surface-border px-3 py-2 text-left font-bold text-fg-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} className="border-b border-surface-border px-3 py-2 tabular-nums text-fg">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function ArticleBody({ sections }: { sections: ArticleSection[] }) {
  return (
    <div className="space-y-12">
      {sections.map((section, i) => (
        <section key={section.heading} aria-labelledby={`section-${i}`}>
          <h2 id={`section-${i}`} className="mb-4 border-l-4 border-accent pl-3 font-display text-xl font-bold sm:text-2xl">
            {section.heading}
          </h2>
          <div className="space-y-4">
            {section.blocks.map((block, j) => (
              <Block key={j} block={block} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
