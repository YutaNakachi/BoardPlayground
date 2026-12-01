import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { showFullCatalogCover, UNLISTED_CATALOG_COVERS } from "@/lib/catalog-cover";
import { getAllRegisteredGames, getRegisteredGameBySlug, ORIGIN_LABEL, type GameMeta } from "@/lib/games";
import { SITE_NAME, SITE_NAME_EN } from "@/lib/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "ゲームのルールと遊び方";
const COVER_HEIGHT = 386;

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getAllRegisteredGames().map((game) => ({ slug: game.slug }));
}

const CHIP_STYLE = {
  display: "flex",
  alignItems: "center",
  padding: "10px 24px",
  borderRadius: 999,
  fontSize: 30,
  fontWeight: 700,
  background: "rgba(255,255,255,0.08)",
  border: "2px solid rgba(255,255,255,0.18)",
  color: "#e2e8f0",
} as const;

async function loadCover(game: GameMeta): Promise<string | null> {
  if (game.listed === false && !UNLISTED_CATALOG_COVERS.has(game.slug)) return null;
  try {
    const image = await readFile(join(process.cwd(), "public", "games", game.slug, "catalog-cover.webp"));
    const showFullBoard = showFullCatalogCover(game.slug);
    // OGP のレンダラーに渡す画像だけ WebP から JPEG に変換する。
    const jpeg = await sharp(image)
      .resize({
        width: size.width,
        height: COVER_HEIGHT,
        fit: showFullBoard ? "contain" : "cover",
        background: "#16121e",
        position: game.slug === "slide-puzzle" ? "south" : "centre",
      })
      .jpeg({ quality: 88 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function IllustratedGameImage({ game, cover }: { game: GameMeta; cover: string }) {
  const chips = [
    ORIGIN_LABEL[game.origin],
    `${game.players}人`,
    `約${game.durationMinutes}分`,
  ];
  return (
    <div style={{
      width: "100%", height: "100%", display: "flex", flexDirection: "column",
      background: "#16121e", color: "#f4f0f8",
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders this to a PNG. */}
      <img src={cover} alt="" width={size.width} height={COVER_HEIGHT} />
      <div style={{
        display: "flex", flexDirection: "column", flex: 1, justifyContent: "center",
        padding: "24px 52px", borderTop: "5px solid #ff5c8a",
      }}>
        <div style={{
          display: "flex", fontSize: game.title.length > 16 ? 54 : 72,
          fontWeight: 800, lineHeight: 1.12, marginBottom: 22, color: "#ffffff",
        }}>
          {game.title}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {chips.map((chip) => (
              <div key={chip} style={{ ...CHIP_STYLE, fontSize: 24, padding: "8px 19px" }}>
                {chip}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", color: "#ffacc5", fontSize: 31, fontWeight: 700 }}>
            {SITE_NAME}
          </div>
        </div>
      </div>
    </div>
  );
}

/** ゲームごとの OG 画像（サイト共通 OG と同じ配色）。日本語は next/og の動的フォント取得に任せる */
export default async function GameOpenGraphImage({ params }: Props) {
  const { slug } = await params;
  const game = getRegisteredGameBySlug(slug);
  const cover = game ? await loadCover(game) : null;
  if (game && cover) {
    return new ImageResponse(<IllustratedGameImage game={game} cover={cover} />, size);
  }
  const title = game?.title ?? SITE_NAME;
  const titleSize = title.length > 12 ? 72 : title.length > 8 ? 88 : 104;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(145deg, #1c1826 0%, #12101a 45%, #0e0c14 100%)",
          color: "#f4f0f8",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          {game ? (
            <div style={{ display: "flex", gap: 16 }}>
              <div style={CHIP_STYLE}>{ORIGIN_LABEL[game.origin]}</div>
              <div style={CHIP_STYLE}>{`${game.players}人`}</div>
              <div style={CHIP_STYLE}>{`約${game.durationMinutes}分`}</div>
            </div>
          ) : null}
          <div
            style={{
              marginTop: 48,
              fontSize: titleSize,
              fontWeight: 800,
              lineHeight: 1.15,
              background: "linear-gradient(90deg, #ff5c8a, #ffc14d)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            {title}
          </div>
          <div style={{ marginTop: 20, fontSize: 36, color: "#e2e8f0" }}>
            ルールと遊び方をチェックして、無料ですぐ遊べる
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              display: "flex",
              width: 72,
              height: 72,
              borderRadius: 18,
              background: "linear-gradient(135deg, #ff5c8a 0%, #ffb347 100%)",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 34,
              fontWeight: 800,
              color: "#ffffff",
            }}
          >
            ボ
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 40, fontWeight: 800, color: "#ffffff" }}>{SITE_NAME}</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: "#94a3b8", letterSpacing: "0.04em" }}>
              {SITE_NAME_EN}
            </div>
          </div>
        </div>
      </div>
    ),
    size
  );
}
