import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { articleBySlug, articles } from "@/lib/learn/articles";
import { jsonLdScript, pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return articles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = articleBySlug(slug);
  if (!article) return { title: "広東語の読みもの", robots: { index: false, follow: false } };
  return pageMetadata({
    title: `${article.title}｜広東語の読みもの`,
    description: `${article.summary} 広東語の学習記事です。`,
    path: `/articles/${article.slug}`,
  });
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = articleBySlug(slug);
  if (!article) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.summary,
    inLanguage: "ja",
    author: {
      "@type": "Person",
      name: "sakon hiroki スラング先生",
    },
  };

  return (
    <LearnFrame>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <p className="lr-muted"><Link href="/articles">読みもの</Link></p>
      <h1>{article.title}</h1>
      {article.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      <Link className="lr-card" href="/quiz">クイズへ</Link>
    </LearnFrame>
  );
}
