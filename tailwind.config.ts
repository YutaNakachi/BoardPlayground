import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        /** 背景面。base < DEFAULT < raised < overlay の順に明るい */
        surface: {
          base: "#0e0c14",
          DEFAULT: "#12101a",
          raised: "#1c1826",
          overlay: "#262033",
          border: "#3d3550",
        },
        /**
         * ブランドのピンク。DEFAULT はアクセント線・アイコン・大きい文字用。
         * 白文字を載せる塗り（選択中チップ・バッジ・ボタン）は strong（白文字 5:1）。
         */
        accent: {
          DEFAULT: "#ff5c8a",
          hover: "#ff7aa3",
          muted: "#e84a76",
          strong: "#d02a63",
          "strong-hover": "#b9265c",
          warm: "#ffb347",
        },
        /**
         * 盤面の素材色（プレイ画面の盤だけで使う）。
         * wood = 盤の外枠、maple = 五目の明るい木目、kaya = 将棋盤、line / ink = 罫線・くぼみ
         */
        board: {
          "wood-light": "#7a4a22",
          wood: "#5c3518",
          "wood-dark": "#3b210e",
          line: "#5a3416",
          ink: "#2a160a",
          maple: "#e2b878",
          "maple-dark": "#cf9e57",
          "maple-hi": "#ecc68a",
          "maple-hi-dark": "#dcae68",
          kaya: "#efd29b",
          "kaya-dark": "#dcb373",
          "kaya-hi": "#f3dcab",
          "kaya-hi-dark": "#e6c286",
        },
        /** 文字色。muted / subtle も surface-raised 上で AA（4.5:1）以上 */
        fg: {
          DEFAULT: "#f4f0f8",
          muted: "#94a3b8",
          subtle: "#8590a5",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-geist-sans)",
          "-apple-system",
          "BlinkMacSystemFont",
          "Hiragino Sans",
          "Hiragino Kaku Gothic ProN",
          "Yu Gothic UI",
          "Meiryo",
          "sans-serif",
        ],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
      backgroundImage: {
        /** マンカラの種・ニムの石など、持ち主のない粒 */
        "board-seed":
          "radial-gradient(circle at 35% 30%, #fff7ed 0%, #fbbf24 55%, #92400e 100%)",
        "board-stone":
          "radial-gradient(circle at 35% 30%, #f8fafc 0%, #94a3b8 55%, #334155 100%)",
      },
      keyframes: {
        diceShake: {
          "0%, 100%": { transform: "rotate(0deg) scale(1)" },
          "25%": { transform: "rotate(-14deg) scale(1.04)" },
          "75%": { transform: "rotate(14deg) scale(1.04)" },
        },
        /** 置いた駒・石のポップイン（prefers-reduced-motion では motion-reduce:animate-none を併用） */
        pieceIn: {
          "0%": { transform: "scale(0.35)", opacity: "0" },
          "70%": { transform: "scale(1.08)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        /** 結果パネル・準備カードの登場 */
        riseIn: {
          "0%": { transform: "translateY(10px) scale(0.97)", opacity: "0" },
          "100%": { transform: "translateY(0) scale(1)", opacity: "1" },
        },
        /** 勝者バッジの小さな揺れ */
        trophyBob: {
          "0%, 100%": { transform: "translateY(0) rotate(0deg)" },
          "50%": { transform: "translateY(-3px) rotate(-4deg)" },
        },
        /** 結果パネルのきらめき */
        sparkle: {
          "0%, 100%": { transform: "scale(0.4)", opacity: "0" },
          "50%": { transform: "scale(1)", opacity: "1" },
        },
        /** 手番が変わったときのバナー切り替え */
        turnSwap: {
          "0%": { transform: "translateX(-6px)", opacity: "0.4" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        /** 上から落ちる石（--drop-rows に落下段数を入れる） */
        dropIn: {
          "0%": { transform: "translateY(calc(var(--drop-rows, 1) * -118%))" },
          "75%": { transform: "translateY(4%)" },
          "100%": { transform: "translateY(0)" },
        },
        /** ソリティアのカードが置かれたとき（移動・めくり） */
        cardLand: {
          "0%": { transform: "translateY(-10px) scale(1.04)", opacity: "0.4" },
          "100%": { transform: "translateY(0) scale(1)", opacity: "1" },
        },
        /** 麻雀ソリティアの牌が消えるとき */
        tileOut: {
          "0%": { transform: "scale(1)", opacity: "1", filter: "brightness(1)" },
          "40%": { transform: "scale(1.12)", opacity: "1", filter: "brightness(1.4)" },
          "100%": { transform: "scale(0.6) translateY(-12px)", opacity: "0", filter: "brightness(1.6)" },
        },
        /** 最終手マーカーの呼吸 */
        lastMove: {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
      },
      animation: {
        "dice-shake": "diceShake 0.12s ease-in-out infinite",
        "piece-in": "pieceIn 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both",
        "rise-in": "riseIn 360ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "trophy-bob": "trophyBob 2.4s ease-in-out infinite",
        sparkle: "sparkle 1.8s ease-in-out infinite",
        "turn-swap": "turnSwap 280ms ease-out both",
        "last-move": "lastMove 1.6s ease-in-out infinite",
        "card-land": "cardLand 220ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "tile-out": "tileOut 320ms ease-out both",
        "drop-in": "dropIn 320ms cubic-bezier(0.5, 0, 0.75, 0) both",
      },
    },
  },
  plugins: [],
};

export default config;
