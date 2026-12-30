import Link from "next/link";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { articleQueue, articles } from "@/lib/learn/articles";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語の読みもの",
  description: "広東語の学習記事です。唔該と多謝の違い、我の粵拼 ngo5 など、香港の日常会話でつまずきやすい点を短く説明します。",
  path: "/articles",
});

export default function ArticlesPage() {
  return (
    <LearnFrame>
      <h1>読みもの</h1>
      <div className="lr-grid">
        {articles.map((article) => (
          <Link className="lr-card" key={article.slug} href={`/articles/${article.slug}`}>
            <strong>{article.title}</strong>{article.summary}
          </Link>
        ))}
      </div>
      <h2>次に書く</h2>
      <ul>{articleQueue.map((title) => <li key={title}>{title}</li>)}</ul>
    </LearnFrame>
  );
}
