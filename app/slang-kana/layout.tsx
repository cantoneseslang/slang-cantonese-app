import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "粵拼とスラング式カタカナ",
  description: "広東語の粵拼とスラング式カタカナの対応表です。声母・韻母・声調を見ながら、発音の書き方を確認できます。",
  path: "/slang-kana",
});

export default function SlangKanaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
