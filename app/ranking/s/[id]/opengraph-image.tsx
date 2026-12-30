import { ImageResponse } from "next/og";
import { loadShare } from "@/lib/learn/rank-store";
import { boardLabel, formatScore, scoreUnit } from "@/lib/learn/rank-types";

export const alt = "広東語クイズの順位";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const runtime = "nodejs";

const fontUrl = "https://cdn.jsdelivr.net/fontsource/fonts/noto-sans-jp@5.2.6/japanese-700-normal.woff";
let fontData: Promise<ArrayBuffer | null> | null = null;

function font() {
  if (!fontData) {
    fontData = fetch(fontUrl).then((response) => (response.ok ? response.arrayBuffer() : null)).catch(() => null);
  }
  return fontData;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await loadShare(id);
  const place = card ? `${card.place}位` : "順位なし";
  const name = card?.name ?? "音れん";
  const board = card ? boardLabel(card.board) : "ランキング";
  const score = card ? `${formatScore(card.score)}${scoreUnit(card.board)}` : "";
  const above = !card ? "" : card.place === 1 ? "いま先頭" : `上には${card.above}人`;
  const rows = card?.rows ?? [];
  const data = await font();

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ece7db", color: "#171512", fontFamily: "NotoSansJP" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "64px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 28, fontWeight: 700 }}>
            <div style={{ display: "flex", width: 48, height: 48, borderRadius: 12, background: "#e63b2f", color: "#fff", alignItems: "center", justifyContent: "center", marginRight: 14 }}>音</div>
            音れん
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 28 }}>{board}</div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 132, fontWeight: 700, lineHeight: 1, letterSpacing: -4 }}>{place}</div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 32 }}>{above}</div>
          <div style={{ display: "flex", marginTop: 18, fontSize: 40 }}>{name}</div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 32 }}>{score}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 460, margin: 36, padding: "28px 24px", background: "#fffdf8", borderRadius: 28 }}>
          {rows.map((row) => {
            const metal = row.place === 1
              ? { bg: "#FFF6D4", bar: "#F5B301", ink: "#6B4E00", stops: ["#FFE98A", "#F5B301", "#B8860B"], width: 40 }
              : row.place === 2
                ? { bg: "#F3F5F8", bar: "#C9D1D9", ink: "#3D4451", stops: ["#FFFFFF", "#C9D1D9", "#8A94A6"], width: 34 }
                : row.place === 3
                  ? { bg: "#FBE8D4", bar: "#CD7F32", ink: "#5C3317", stops: ["#F5C396", "#CD7F32", "#8C5A2B"], width: 34 }
                  : null;
            return (
              <div key={`${row.place}-${row.name}`} style={{ display: "flex", alignItems: "center", minHeight: metal ? 78 : 64, padding: "0 12px", borderRadius: 14, background: metal ? metal.bg : row.mine ? "#fff1ef" : "transparent", color: metal ? metal.ink : "#171512", fontSize: 28 }}>
                <div style={{ display: "flex", width: 8, height: 36, background: metal ? metal.bar : row.mine ? "#e63b2f" : "transparent", marginRight: 14 }} />
                {metal ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 64 }}>
                    <svg width={metal.width} height={Math.round(metal.width * 52 / 64)} viewBox="0 0 64 52">
                      <defs>
                        <linearGradient id={`ogc${row.place}`} x1="32" y1="2" x2="32" y2="50" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor={metal.stops[0]} />
                          <stop offset="52%" stopColor={metal.stops[1]} />
                          <stop offset="100%" stopColor={metal.stops[2]} />
                        </linearGradient>
                      </defs>
                      <path fill={`url(#ogc${row.place})`} stroke={metal.stops[2]} strokeWidth="1.6" strokeLinejoin="round" d="M4 38 L8 18 L16 30 L22 14 L28 30 L32 6 L36 30 L42 14 L48 30 L56 18 L60 38 V48 H4 Z" />
                      <circle cx="32" cy="43" r="3.1" fill="#D92D20" />
                    </svg>
                    <div style={{ display: "flex", fontSize: 22, fontWeight: 700 }}>{row.place}</div>
                  </div>
                ) : (
                  <div style={{ display: "flex", width: 64 }}>{row.place}</div>
                )}
                <div style={{ display: "flex", flex: 1 }}>{row.name}</div>
                <div style={{ display: "flex", fontWeight: metal ? 700 : 400 }}>{formatScore(row.score)}</div>
              </div>
            );
          })}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: data ? [{ name: "NotoSansJP", data, weight: 700 }] : [],
    },
  );
}
