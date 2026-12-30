import { RankingScreen } from "@/components/learn/RankingScreen";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語クイズのランキング",
  description: "広東語クイズの順位表です。意味と発音の成績を見て、学習の位置を確認できます。",
  path: "/ranking",
});

export default function RankingPage() {
  return <RankingScreen />;
}
