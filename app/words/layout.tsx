import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語単語",
  description: "広東語の単語一覧です。漢字と日本語訳から語を探し、粵拼とスラング式カタカナの発音ページへ進めます。",
  path: "/words",
});

export default function WordsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
