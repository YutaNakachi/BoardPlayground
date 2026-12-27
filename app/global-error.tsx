"use client";

import "../app/globals.css";

// ルートレイアウトが失敗しても、ルーターを使わずに復帰できるようにする。
export default function GlobalError() {
  const en = typeof window !== "undefined" && /^\/en(\/|$)/.test(window.location.pathname);
  return (
    <html lang={en ? "en" : "ja"}>
      <body className="grid min-h-screen place-items-center p-5">
        <main className="space-y-5 text-center">
          <h1 className="font-display text-xl font-bold">
            {en ? "Something went wrong." : "ページを表示できませんでした"}
          </h1>
          <button type="button" className="btn-primary btn-md min-h-11" onClick={() => window.location.reload()}>
            {en ? "Reload" : "再読み込み"}
          </button>
          <p>
            <a className="inline-flex min-h-11 items-center underline" href={en ? "/en" : "/"}>
              {en ? "All games" : "ゲーム一覧に戻る"}
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
