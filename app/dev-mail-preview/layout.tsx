import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/dev-mail-preview");

export default function DevMailPreviewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
