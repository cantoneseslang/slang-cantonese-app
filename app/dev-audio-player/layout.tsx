import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("/dev-audio-player");

export default function DevAudioPlayerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
