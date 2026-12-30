import Link from "next/link";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { bandLabel, genreCount, genres } from "@/lib/learn/catalog";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語単語帳",
  description: "広東語の単語帳です。挨拶、店、食事、暮らしのジャンルごとに語を並べ、意味と発音の確認やクイズへ進めます。",
  path: "/lists",
});

export default function ListsPage() {
  return (
    <LearnFrame>
      <h1>単語帳</h1>
      <p className="lr-muted">教室で配る公式の範囲です。自作の帳はまだありません。</p>
      <div className="lr-list">
        {genres.map((genre) => (
          <Link className="lr-word" key={genre.id} href={`/lists/${genre.id}`}>
            <b>{genre.title}</b>
            <span>{bandLabel(genre.band)}　{genreCount(genre.id)}語</span>
          </Link>
        ))}
      </div>
    </LearnFrame>
  );
}
