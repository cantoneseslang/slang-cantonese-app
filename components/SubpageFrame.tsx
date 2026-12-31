import Link from 'next/link';

const CHECK_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 12.5l5.5 5.5L20 6.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function FeatCheck() {
  return <span className="feat-check">{CHECK_ICON}</span>;
}

export default function SubpageFrame({
  path,
  children,
}: {
  path: string;
  children: React.ReactNode;
}) {
  return (
    <div className="home-neon subpage-shell">
      <header className="home-header">
        <div className="home-header-inner">
          <Link href="/" className="home-logo" style={{ textDecoration: 'none', color: 'inherit' }} aria-label="スラング式カントン語音れん">
            <span className="home-stamp" aria-hidden="true">音</span>
            <span>
              <b>スラング式カントン語音れん</b>
              <span className="home-logo-sub">SLANG CANTONESE · OTO REN</span>
            </span>
          </Link>
          <div className="home-tools">
            <Link href="/" className="home-tool" aria-label="残量はトップページで確認">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4.5 15a8 8 0 1 1 15 0"/><path d="M12 15l4.2-4.2"/><path d="M2.5 15h2"/><path d="M19.5 15h2"/><path d="M12 4.5v2"/></svg>
              残量
            </Link>
            <Link href="/" className="home-burger" aria-label="アカウントと設定はトップページで開く">
              <span className="lines" aria-hidden="true"><i /><i /><i /></span>
            </Link>
          </div>
          <nav className="home-nav" aria-label="メインメニュー">
            <Link href="/quiz">クイズ</Link>
            <Link href="/#dict">辞書</Link>
            <Link href="/#tones">六声</Link>
            <Link href="/pronunciation">発音チェック</Link>
            <Link href="/#food">茶餐廳</Link>
            <Link href="/?open=interpreter">同時通訳</Link>
            <Link href="/">料金</Link>
            <Link href="/login">ログイン</Link>
          </nav>
        </div>
      </header>

      <article className="subpage">
        <div className="sub-inner">
          <p className="sub-crumb">HOME / <b>{path}</b></p>
          {children}
        </div>
      </article>

    </div>
  );
}
