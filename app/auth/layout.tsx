import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/auth");

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
