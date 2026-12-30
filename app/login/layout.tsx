import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/login", "ログイン");

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
