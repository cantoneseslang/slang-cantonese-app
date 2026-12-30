import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { genreById, itemById, items, itemsInGenre, plainJapanese } from "@/lib/learn/catalog";
import { readingFor } from "@/lib/learn/server-readings";
import { jsonLdScript, pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return items.map((item) => ({ id: item.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = itemById(id);
  if (!item) {
    return { title: "広東語辞書", robots: { index: false, follow: false } };
  }
  const reading = readingFor(item.hanzi, item.japanese);
  const japanese = plainJapanese(item.japanese);
  const title = `${item.hanzi}（${reading.jyutping}）の意味・発音｜広東語辞書`;
  const description = `${item.hanzi}は広東語で「${japanese}」。粵拼は ${reading.jyutping}、スラング式カタカナは ${reading.kana}。意味と発音を辞書で確認できます。`;
  return pageMetadata({
    title,
    description,
    path: `/words/${item.id}`,
  });
}

export default async function WordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = itemById(id);
  if (!item) notFound();

  const reading = readingFor(item.hanzi, item.japanese);
  const japanese = plainJapanese(item.japanese);
  const genreNames = item.genres.map((genreId) => genreById(genreId)?.title).filter(Boolean);
  const related = item.genres
    .flatMap((genreId) => itemsInGenre(genreId))
    .filter((other, index, list) => other.id !== item.id && list.findIndex((row) => row.id === other.id) === index)
    .slice(0, 8);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name: item.hanzi,
    description: japanese,
    inLanguage: "zh-HK",
    url: `https://slang-cantonese-app.vercel.app/words/${item.id}`,
  };

  return (
    <LearnFrame>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <p className="lr-muted">{genreNames.join(" / ")}</p>
      <h1 className="lr-hanzi">{item.hanzi}</h1>
      <p>{japanese}</p>
      {reading.ok ? (
        <p className="lr-reading">
          {reading.jyutping}
          <br />
          <span className="lr-kana">{reading.kana}</span>
        </p>
      ) : (
        <p className="lr-muted">読みが揃っていません。</p>
      )}
      <Link className="lr-card" href={`/quiz?mode=list&genre=${item.genres[0]}`}>
        このジャンルで10問
      </Link>
      {related.length > 0 ? (
        <>
          <h2>同じジャンルの広東語</h2>
          <div className="lr-list">
            {related.map((other) => (
              <Link className="lr-word" key={other.id} href={`/words/${other.id}`}>
                <b>{other.hanzi}</b>
                <span>{plainJapanese(other.japanese)}</span>
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </LearnFrame>
  );
}
