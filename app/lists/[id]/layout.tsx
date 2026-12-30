import type { Metadata } from "next";
import { genreById, genreCount } from "@/lib/learn/catalog";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const genre = genreById(id);
  if (!genre) {
    return { title: "広東語単語帳", robots: { index: false, follow: false } };
  }
  return pageMetadata({
    title: `${genre.title}｜広東語単語帳`,
    description: `広東語の単語帳「${genre.title}」です。${genreCount(genre.id)}語の意味と発音を確認し、この範囲でクイズもできます。`,
    path: `/lists/${genre.id}`,
  });
}

export default function ListLayout({ children }: { children: React.ReactNode }) {
  return children;
}
