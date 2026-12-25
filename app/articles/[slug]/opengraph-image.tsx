import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getAllArticles, getArticleBySlug } from "@/lib/articles";
import { SITE_NAME } from "@/lib/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "ボドパッ！の特集";
export const dynamicParams = false;
const COVER_HEIGHT = 330;

/** 共有用の画像を持つ記事（ogImage のあるもの）だけ作る */
export function generateStaticParams() {
  return getAllArticles().filter((article) => article.ogImage).map(({ slug }) => ({ slug }));
}

export default async function ArticleOpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const og = getArticleBySlug(slug)?.ogImage;
  if (!og) notFound();
  const width = size.width / og.games.length;
  const covers = await Promise.all(
    og.games.map(async (game) => {
      const image = await readFile(join(process.cwd(), "public", "games", game, "catalog-cover.webp"));
      const jpeg = await sharp(image).resize({ width, height: COVER_HEIGHT, fit: "cover" }).jpeg({ quality: 88 }).toBuffer();
      return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    })
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#16121e", color: "#ffffff" }}>
        <div style={{ display: "flex" }}>
          {covers.map((cover, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders this to a PNG.
            <img key={i} src={cover} alt="" width={width} height={COVER_HEIGHT} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", padding: "20px 52px", borderTop: "5px solid #ff5c8a" }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#ffc14d" }}>{og.label}</div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 62, fontWeight: 800, lineHeight: 1.15 }}>{og.title}</div>
          <div style={{ display: "flex", marginTop: 20, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", fontSize: 28, color: "#e2e8f0" }}>{og.note}</div>
            <div style={{ display: "flex", color: "#ffacc5", fontSize: 31, fontWeight: 700 }}>{SITE_NAME}</div>
          </div>
        </div>
      </div>
    ),
    size
  );
}
