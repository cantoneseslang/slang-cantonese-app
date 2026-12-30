"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/app/learn/learn.css";

const links = [
  ["/", "辞書"],
  ["/quiz", "クイズ"],
  ["/ranking", "ランキング"],
  ["/diagnostic", "診断"],
  ["/words", "単語"],
  ["/lists", "単語帳"],
  ["/articles", "読みもの"],
  ["/teachers", "教室"],
  ["/dashboard", "記録"],
];

export function LearnFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "";
  return (
    <div className="home-neon" style={{ minHeight: "100vh" }}>
      <div className="home-flow">
        <header className="home-header">
          <div className="home-header-inner">
            <Link href="/" className="home-logo learn-logo">
              <span className="home-stamp" aria-hidden="true">音</span>
              <span>
                <b>スラング式カントン語音れん</b>
                <span className="home-logo-sub">SLANG CANTONESE · OTO REN</span>
              </span>
            </Link>
            <nav className="home-nav" aria-label="学習">
              {links.map(([href, label]) => {
                const on = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
                return (
                  <Link key={href} href={href} data-on={on}>
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </header>
        <main className="slot-hero learn-main">{children}</main>
      </div>
    </div>
  );
}
