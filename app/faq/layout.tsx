import { faqs } from "@/lib/faq";
import { jsonLdScript, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "よくある質問",
  description: "スラング式カントン語音れんのよくある質問です。広東語の発音、粵拼、スラング式カタカナ、日本語からの調べ方をまとめています。",
  path: "/faq",
});

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  inLanguage: "ja",
  mainEntity: faqs.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(faqLd) }}
      />
      {children}
    </>
  );
}
