"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const HIDDEN_PREFIXES = ["/admin", "/login", "/payment", "/dashboard", "/auth"];

const LINKS: { href: string; label: string }[] = [
  { href: "/", label: "広東語辞書" },
  { href: "/zh-hk", label: "廣東話版" },
  { href: "/words", label: "広東語単語" },
  { href: "/lists", label: "広東語単語帳" },
  { href: "/quiz", label: "広東語クイズ" },
  { href: "/diagnostic", label: "広東語診断" },
  { href: "/articles", label: "広東語の読みもの" },
  { href: "/slang-kana", label: "粵拼とカタカナ" },
  { href: "/learn", label: "広東語の学習" },
  { href: "/faq", label: "よくある質問" },
  { href: "/about", label: "運営者情報" },
  { href: "/legal/terms", label: "利用規約" },
  { href: "/legal/privacy", label: "プライバシー" },
];

export default function SiteFooter() {
  const path = usePathname() ?? "";
  if (HIDDEN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return null;
  }

  return (
    <footer className="site-foot">
      <nav className="site-foot-links" aria-label="サイト内リンク">
        {LINKS.map((link, index) => (
          <span key={link.href}>
            {index > 0 ? <span className="dot">·</span> : null}
            <Link href={link.href}>{link.label}</Link>
          </span>
        ))}
      </nav>
    </footer>
  );
}
