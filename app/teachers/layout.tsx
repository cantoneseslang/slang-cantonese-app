import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語の教室向け案内",
  description: "教室で広東語教材を使うときの確認項目です。ログインなしのURLで開き、クイズや発音表示が動くかを見ます。",
  path: "/teachers",
});

export default function TeachersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
