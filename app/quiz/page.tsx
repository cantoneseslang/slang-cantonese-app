import { Suspense } from "react";
import { QuizScreen } from "@/components/learn/QuizScreen";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語クイズ",
  description: "広東語クイズです。漢字を見て日本語の意味を選ぶ回と、粵拼・スラング式カタカナを選ぶ回で、単語の意味と発音を確かめます。",
  path: "/quiz",
});

export default function QuizPage() {
  return (
    <Suspense fallback={<p>読み込み中</p>}>
      <QuizScreen />
    </Suspense>
  );
}
