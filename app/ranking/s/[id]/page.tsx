import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { RankPoster } from "@/components/learn/RankPoster";
import { loadShare } from "@/lib/learn/rank-store";
import { boardLabel, formatScore, scoreUnit } from "@/lib/learn/rank-types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const card = await loadShare(id);
  if (!card) return { title: "ランキング | 音れん", robots: { index: false, follow: false } };
  const title = `${card.place}位 ${card.name} | 音れん`;
  const description = `広東語クイズの${boardLabel(card.board)}で${card.place}位。${formatScore(card.score)}${scoreUnit(card.board)}。`;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "スラング式カントン語音れん",
      images: [{ url: `/ranking/s/${id}/opengraph-image`, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title, description, images: [`/ranking/s/${id}/opengraph-image`] },
  };
}

export default async function SharedRankPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await loadShare(id);
  if (!card) notFound();
  return (
    <LearnFrame>
      <p className="lr-muted">共有された順位です。絵は、渡したときの位置のままです。</p>
      <h1>{card.place}位</h1>
      <RankPoster card={card} />
      <div className="lr-row">
        <Link className="lr-card" href="/quiz">同じクイズで並ぶ</Link>
        <Link className="lr-card" href="/ranking">いまのランキング</Link>
      </div>
    </LearnFrame>
  );
}
