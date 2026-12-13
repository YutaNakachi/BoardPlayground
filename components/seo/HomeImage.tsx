import { ImageResponse } from "next/og";
import { SITE_NAME_EN, SITE_TAGLINE, SITE_TAGLINE_SUB } from "@/lib/site";
import { locales, type Locale } from "@/lib/i18n";
import { home } from "@/lib/i18n/en";

const size = { width: 1200, height: 630 };

export function homeImage(locale: Locale) {
  const english = locale === "en";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(145deg, #1c1826 0%, #12101a 45%, #0e0c14 100%)",
          color: "#f4f0f8",
        }}
      >
        <div
          style={{
            display: "flex",
            width: 80,
            height: 80,
            borderRadius: 20,
            background: "linear-gradient(135deg, #ff5c8a 0%, #ffb347 100%)",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 36,
            fontWeight: 800,
            color: "#ffffff",
          }}
        >
          {english ? "B" : "ボ"}
        </div>
        <div
          style={{
            marginTop: 36,
            fontSize: 72,
            fontWeight: 800,
            background: "linear-gradient(90deg, #ff5c8a, #ffc14d)",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {locales[locale].name}
        </div>
        <div style={{ marginTop: 12, fontSize: 28, fontWeight: 600, color: "#94a3b8", letterSpacing: "0.04em" }}>
          {english ? home.title : SITE_NAME_EN}
        </div>
        <div style={{ marginTop: 20, fontSize: 30, color: "#e2e8f0", lineHeight: 1.5 }}>
          {english ? home.heading : SITE_TAGLINE}
        </div>
        <div style={{ marginTop: 12, fontSize: 26, color: "#94a3b8", lineHeight: 1.5 }}>
          {english ? home.intro : SITE_TAGLINE_SUB}
        </div>
      </div>
    ),
    size
  );
}
