import Link from "next/link";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { genreById, genres, itemsInGenre, plainJapanese } from "@/lib/learn/catalog";

export function generateStaticParams() {
  return genres.map((genre) => ({ id: genre.id }));
}

export default async function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const genre = genreById(id);
  if (!genre) return <LearnFrame><h1>単語帳がありません</h1></LearnFrame>;
  const rows = itemsInGenre(genre.id);
  return (
    <LearnFrame>
      <h1>{genre.title}</h1>
      <p>{rows.length}語</p>
      <Link className="lr-card" href={`/quiz?mode=list&genre=${genre.id}`}>この単語帳で10問</Link>
      <div className="lr-list">
        {rows.map((item) => (
          <Link className="lr-word" key={item.id} href={`/words/${item.id}`}>
            <b>{item.hanzi}</b>
            <span>{plainJapanese(item.japanese)}</span>
          </Link>
        ))}
      </div>
    </LearnFrame>
  );
}
