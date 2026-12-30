import { jsonLdScript, SITE_URL } from "@/lib/seo";

export const HOME_DEFINITION =
  "スラング式カントン語音れんは、香港で使われる広東語（粵語・廣東話）の単語やフレーズを、漢字・粵拼（Jyutping）・スラング式カタカナ・音声・日本語訳で確認できる辞書です。広東語を初めて学ぶ日本語話者や、香港の日常会話をその場で話したい人のために、粵拼が読めなくてもカタカナを見て音声を真似できるようにしています。";

export const HOME_FAQS = [
  {
    question: "スラング式カントン語音れんとは何ですか？",
    answer:
      "香港で使われる広東語（粵語・廣東話）の単語やフレーズを、漢字・粵拼（Jyutping）・スラング式カタカナ・音声・日本語訳で確認できる辞書です。言葉を選ぶか検索し、音声を聞いてカタカナを見ながら真似できます。日本語から広東語、広東語から日本語への翻訳と発音確認もできます。",
  },
  {
    question: "広東語の単語の意味と発音はどう調べますか？",
    answer:
      "入力欄に広東語を入れて『広東語発音』を押すか、単語一覧や単語帳から言葉を選んでください。漢字・粵拼・スラング式カタカナ・日本語訳と音声を確認できます。",
  },
  {
    question: "日本語から広東語に翻訳できますか？",
    answer:
      "はい。入力欄に日本語を入れて『日訳+広東語発音』を押すと、広東語の表記と発音を確認できます。",
  },
  {
    question: "粵拼とは何ですか？",
    answer:
      "香港語言學學會粵語拼音方案の略称で、Jyutpingとも呼ばれます。アルファベットと声調を表す数字で広東語の発音を表記する方法です。",
  },
  {
    question: "スラング式カタカナとは何ですか？",
    answer:
      "広東語をまだ学んでいない日本語話者や初心者が発音しやすいよう、独自の変換ルールで広東語の音をカタカナで表した表記です。粵拼が読めなくても、カタカナを見ながら音声を真似できます。",
  },
] as const;

export const HOME_HOWTO_STEPS = [
  { name: "言葉を選ぶ", text: "検索するか、カードをタップ。それだけ。" },
  { name: "ボタンを押す", text: "赤い「聞く」を押せば、発音がすぐ流れる。" },
  { name: "真似して言う", text: "カタカナを見ながら口に出すだけ。完了。" },
] as const;

export const HOME_TERMS = [
  {
    name: "広東語",
    description:
      "香港・マカオ・広東省などで話される言語で、言語学では粵語と呼ばれます。香港では廣東話とも呼ばれ、書くときは繁体字を使うのが一般的です。",
  },
  {
    name: "粵拼",
    description:
      "香港語言學學會粵語拼音方案の略称（Jyutping）。アルファベットと声調を表す数字で広東語の発音を表記します。",
  },
  {
    name: "声調",
    description: "広東語の音の高さの型。粵拼では音節の末尾の数字1から6で表します。",
  },
] as const;

const homeJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "FAQPage",
      inLanguage: "ja",
      mainEntity: HOME_FAQS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    },
    {
      "@type": "HowTo",
      name: "広東語の単語の調べ方・発音の確認手順",
      inLanguage: "ja",
      step: HOME_HOWTO_STEPS.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: step.name,
        text: step.text,
      })),
    },
    {
      "@type": "DefinedTermSet",
      name: "広東語・粵拼・声調の用語集",
      inLanguage: "ja",
      url: SITE_URL,
      hasDefinedTerm: HOME_TERMS.map((term) => ({
        "@type": "DefinedTerm",
        name: term.name,
        description: term.description,
        inDefinedTermSet: "広東語・粵拼・声調の用語集",
      })),
    },
  ],
};

export function GeoHomeDefinition() {
  return <p className="home-geo-def">{HOME_DEFINITION}</p>;
}

export function GeoHomeFaq() {
  return (
    <section className="home-geo-faq" aria-labelledby="home-geo-faq-title">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd) }}
      />
      <h2 id="home-geo-faq-title">よくある質問</h2>
      {HOME_FAQS.map((item) => (
        <section key={item.question}>
          <h3>{item.question}</h3>
          <p>{item.answer}</p>
        </section>
      ))}
    </section>
  );
}
