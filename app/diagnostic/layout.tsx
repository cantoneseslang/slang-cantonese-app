import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "広東語診断",
  description: "広東語の診断です。20問で意味と発音の理解を確かめ、この教材の中での位置を見ます。",
  path: "/diagnostic",
});

export default function DiagnosticLayout({ children }: { children: React.ReactNode }) {
  return children;
}
