import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "お問い合わせ",
  description: "スラング式カントン語音れんへのお問い合わせです。広東語辞書の使い方や不具合について連絡できます。",
  path: "/contact",
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
