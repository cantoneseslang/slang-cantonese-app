import Link from "next/link";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { genres, items } from "@/lib/learn/catalog";
import { AUTHOR_NAME, AUTHOR_SAME_AS, jsonLdScript, pageMetadata, SITE_URL } from "@/lib/seo";

const description =
  "広東語の単語を見て日本語を選ぶ学習面です。クイズ、診断、単語帳、読みもので、香港の日常会話を声に出して覚えます。";

export const metadata = pageMetadata({
  title: "広東語の学習",
  description,
  path: "/learn",
});

const courseLd = {
  "@context": "https://schema.org",
  "@type": "Course",
  name: "広東語の学習",
  description,
  url: `${SITE_URL}/learn`,
  inLanguage: "ja",
  provider: {
    "@type": "Person",
    name: AUTHOR_NAME,
    sameAs: AUTHOR_SAME_AS,
  },
  teaches: "広東語の単語とフレーズの意味と発音",
  hasPart: [
    { "@type": "WebPage", name: "クイズ", url: `${SITE_URL}/quiz` },
    { "@type": "WebPage", name: "診断", url: `${SITE_URL}/diagnostic` },
    { "@type": "WebPage", name: "単語帳", url: `${SITE_URL}/lists` },
    { "@type": "WebPage", name: "読みもの", url: `${SITE_URL}/articles` },
  ],
};

export default function LearnPage() {
  return (
    <LearnFrame>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(courseLd) }}
      />
      <p className="lr-muted">広東語の単語とフレーズを、意味と発音に分けて練習する学習面です。</p>
      <h1>一声ずつ、口に出せるように。</h1>
      <p>広東語を見て、日本語を選ぶ。字を見れば分かる語は出さない。語は {items.length}。ジャンルは {genres.length}。</p>
      <div className="lr-grid">
        <Link className="lr-card" href="/quiz"><strong>クイズ</strong>漢字か、音声だけ。</Link>
        <Link className="lr-card" href="/ranking"><strong>ランキング</strong>順位の絵を、Xとリンクで渡す。</Link>
        <Link className="lr-card" href="/diagnostic"><strong>診断</strong>20問で、この教材の中の位置を見る。</Link>
        <Link className="lr-card" href="/lists"><strong>単語帳</strong>挨拶、店、食事、暮らし。</Link>
        <Link className="lr-card" href="/articles"><strong>読みもの</strong>唔該と多謝、我は ngo5。</Link>
        <Link className="lr-card" href="/teachers"><strong>教室</strong>URLで配る。名簿はない。</Link>
        <Link className="lr-card" href="/dashboard"><strong>記録</strong>このブラウザにだけ残る。</Link>
      </div>
    </LearnFrame>
  );
}
