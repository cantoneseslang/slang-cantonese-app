import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/ranking/s");

export default function RankingShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
