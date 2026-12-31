import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "発音チェック｜スラング式カントン語音れん",
  description:
    "押すだけ。すぐ発音できる廣東話。マイクで録音するだけで声の高さをリアルタイム解析し、広東語（九声六調）・中国語（四声）の正しい声調カーブと比較してフィードバックします。",
};

export default function PronunciationStartPage() {
  return (
    <div className="home-neon">
      <div className="home-shell" style={{ width: "100%", maxWidth: "none", margin: "0 auto", position: "relative", zIndex: 1 }}>
        <div className="home-flow">
          <header className="home-header">
            <div className="home-header-inner">
              <Link href="/" className="home-logo" style={{ textDecoration: "none", color: "inherit" }} aria-label="スラング式カントン語音れん">
                <span className="home-stamp" aria-hidden="true">音</span>
                <span>
                  <b>スラング式カントン語音れん</b>
                  <span className="home-logo-sub">SLANG CANTONESE · OTO REN</span>
                </span>
              </Link>
              <div className="home-tools">
                <Link href="/" className="home-tool" aria-label="残量はトップページで確認">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M4.5 15a8 8 0 1 1 15 0" />
                    <path d="M12 15l4.2-4.2" />
                    <path d="M2.5 15h2" />
                    <path d="M19.5 15h2" />
                    <path d="M12 4.5v2" />
                  </svg>
                  残量
                </Link>
                <Link href="/" className="home-burger" aria-label="トップページに戻る">
                  <span className="lines" aria-hidden="true"><i /><i /><i /></span>
                </Link>
              </div>
              <nav className="home-nav" aria-label="メインメニュー">
                <Link href="/quiz">クイズ</Link>
                <Link href="/#dict">辞書</Link>
                <Link href="/#tones">六声</Link>
                <Link href="/pronunciation" style={{ color: "var(--hn-paper)", background: "var(--hn-panel)" }}>
                  発音チェック
                </Link>
                <Link href="/#food">茶餐廳</Link>
                <Link href="/?open=interpreter">同時通訳</Link>
                <Link href="/">料金</Link>
                <Link href="/login">ログイン</Link>
              </nav>
            </div>
          </header>

          <section className="slot-hero" aria-label="発音チェックのご案内">
            <p className="home-kicker" lang="zh-Hant">廣東話 · 聽得明 · 講得出</p>
            <p className="home-badge">
              録音するだけ、今すぐ声調判定 <i>ONE TAP</i>
            </p>
            <h1 className="home-hero-title">
              押すだけ。
              <br />
              <span className="hl">すぐ発音できる</span>
              <span className="tc">廣東話</span>。
            </h1>
            <p className="home-lead">
              覚えなくて大丈夫。言葉を選んで、<strong>録音ボタンを押すだけ</strong>。
              あなたの声の高さをリアルタイムで解析し、お手本の曲線と見比べながらその場で発音を直せます。広東語（九声六調）も中国語（四声）も、1単語・2単語・連続テストまでその場で練習できます。
            </p>
            <div className="home-geo-def" style={{ marginTop: "14px" }}>
              <p>
                スラング式カントン語音れんの発音チェックは、ただ音声を聞くだけでなく「香港でそのまま通じる声調の高さと流れ」を身につける実践ツールです。お手本音声・スラング式カタカナ・5度表記グラフを見ながら真似して録音するだけで、合っているか・どこを直せばよいかを身近な先生のようにすぐ教えてくれます。
              </p>
            </div>

            <div
              style={{
                marginTop: "26px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "14px",
              }}
            >
              <a
                href="/pronunciation-tool/index.html"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                  padding: "16px 34px",
                  borderRadius: "999px",
                  background: "linear-gradient(145deg, #e63b2f, #c62a20)",
                  color: "#ffffff",
                  fontSize: "19px",
                  fontWeight: 900,
                  textDecoration: "none",
                  letterSpacing: "0.03em",
                  boxShadow: "0 12px 28px rgba(230, 59, 47, 0.34), inset 0 1px 0 rgba(255,255,255,0.22)",
                }}
              >
                <span>発音チェックを始める</span>
                <span aria-hidden="true">→</span>
              </a>
              <span style={{ fontSize: "13px", color: "var(--hn-light-dim)", fontWeight: 600 }}>
                広東語 九声六調・中国語 四声 対応（無料・登録不要）
              </span>
            </div>
          </section>

          <div className="slot-night">
            <div className="home-night-frame" aria-hidden="false" style={{ padding: "24px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                <span className="home-try" style={{ position: "static" }}>リアルタイム声調チェック</span>
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 800,
                    color: "#6ee7b7",
                    background: "rgba(16, 185, 129, 0.16)",
                    border: "1px solid rgba(110, 231, 183, 0.35)",
                    padding: "4px 10px",
                    borderRadius: "999px",
                  }}
                >
                  声域自動合わせ対応
                </span>
              </div>

              <div
                style={{
                  margin: "18px 0",
                  padding: "16px",
                  borderRadius: "16px",
                  background: "rgba(255, 255, 255, 0.05)",
                  border: "1px solid rgba(255, 255, 255, 0.1)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "10px" }}>
                  <span style={{ fontSize: "26px", fontWeight: 900, color: "#f4efe6" }}>
                    你好 <span style={{ fontSize: "14px", fontWeight: 600, color: "#c2bbae" }}>nei5 hou2</span>
                  </span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#fda4af" }}>ネイ ホウ · 5声＋2声</span>
                </div>
                <svg viewBox="0 0 360 110" style={{ width: "100%", height: "110px", display: "block" }} aria-hidden="true">
                  <line x1="12" y1="22" x2="310" y2="22" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                  <line x1="12" y1="55" x2="310" y2="55" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                  <line x1="12" y1="88" x2="310" y2="88" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                  <path d="M 18 22 L 154 22" stroke="rgba(134, 239, 172, 0.32)" strokeWidth="16" strokeLinecap="round" fill="none" />
                  <path d="M 18 82 Q 86 78 154 58" stroke="rgba(253, 164, 175, 0.32)" strokeWidth="16" strokeLinecap="round" fill="none" />
                  <path d="M 176 58 Q 244 48 308 22" stroke="rgba(253, 164, 175, 0.36)" strokeWidth="16" strokeLinecap="round" fill="none" />
                  <path d="M 18 82 Q 86 77 154 58" stroke="#f994a6" strokeWidth="5.5" strokeLinecap="round" fill="none" />
                  <path d="M 176 58 Q 244 48 308 22" stroke="#f994a6" strokeWidth="5.5" strokeLinecap="round" fill="none" />
                  <path d="M 18 85 Q 86 79 152 60" stroke="#e5a000" strokeWidth="5.5" strokeLinecap="round" fill="none" />
                  <path d="M 176 60 Q 242 50 306 24" stroke="#e5a000" strokeWidth="5.5" strokeLinecap="round" fill="none" />
                  <text x="322" y="26" fill="#6ee7b7" fontSize="13" fontWeight="700">一声 55</text>
                  <text x="322" y="59" fill="#6ee7b7" fontSize="13" fontWeight="700">三声 33</text>
                  <text x="322" y="92" fill="#7dd3fc" fontSize="13" fontWeight="700">四声 21</text>
                </svg>
              </div>

              <div className="home-float" style={{ position: "static", width: "100%", boxSizing: "border-box" }}>
                <div className="home-float-hanzi" style={{ color: "#34d399", fontSize: "20px" }}>バッチリ！</div>
                <div className="home-float-mid">
                  <b>声の高さも上がり方もいい感じ！</b>
                  <span>2つ続けて自動判定・10項目テスト付き</span>
                </div>
                <a href="/pronunciation-tool/index.html" className="home-play" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                  始める
                </a>
              </div>
            </div>
            <p className="home-photo-cap">お手本の声調カーブと見比べながら、その場で発音を調整できます。</p>
          </div>
        </div>
      </div>
    </div>
  );
}
