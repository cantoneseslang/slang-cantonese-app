import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/payment");

export default function PaymentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
