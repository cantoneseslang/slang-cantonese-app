import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "利用規約",
  description: "スラング式カントン語音れんの利用規約です。広東語辞書サービスの利用条件を掲載します。",
  path: "/legal/terms",
});

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
