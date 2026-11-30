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
      keyframes: {
        diceShake: {
          "0%, 100%": { transform: "rotate(0deg) scale(1)" },
          "25%": { transform: "rotate(-14deg) scale(1.04)" },
          "75%": { transform: "rotate(14deg) scale(1.04)" },
        },
      },
      animation: {
        "dice-shake": "diceShake 0.12s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
