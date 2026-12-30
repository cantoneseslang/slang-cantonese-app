import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/dashboard", "学習記録");

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
