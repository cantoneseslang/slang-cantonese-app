import type { Metadata } from "next";
import Link from "next/link";
import { jsonLdScript, pageMetadata } from "@/lib/seo";

const title = "廣東話（粵語）發音辭典";
const description =
  "廣東話（粵語）發音辭典。用粵拼同片假名注音查詞，聽發音、睇日文翻譯，仲可以用詞彙、測驗同診斷練習香港日常用語。";

export const metadata: Metadata = pageMetadata({
  title,
  description,
  path: "/zh-hk",
  locale: "zh_HK",
  languages: {
    ja: "/",
    "zh-HK": "/zh-hk",
    "x-default": "/",
  },
});

const definition =
  "スラング式カントン語音れん係一個廣東話（粵語）發音辭典，畀廣東話使用者同學習日文嘅人查香港日常用語嘅漢字、粵拼、片假名注音、日文翻譯同讀音。未識粵拼嘅人，亦可以跟住片假名注音讀出嚟。";

const faqs = [
  {
    question: "呢個辭典係做咩用？",
    answer:
      "用嚟查廣東話詞彙嘅漢字、粵拼、片假名注音同日文意思。撳發音就可以聽讀音，方便跟住讀出嚟。",
  },
  {
    question: "粵拼同片假名注音有咩分別？",
    answer:
      "粵拼係香港語言學學會嘅拼音方案，用字母同聲調數字標音。片假名注音係為日文使用者而設，方便未學過粵拼嘅人跟住讀。",
  },
  {
    question: "可唔可以練習詞彙？",
    answer:
      "可以。詞彙表、測驗同診斷會用同一套廣東話教材，幫你確認意思同讀音。日文版首頁亦可以查詢同翻譯。",
  },
];

const howtoSteps = [
  { name: "揀詞彙", text: "喺詞彙表或者單詞帳揀一個廣東話詞彙。" },
  { name: "撳發音", text: "撳發音掣，聽讀音，同時睇漢字、粵拼、片假名注音同日文翻譯。" },
  { name: "跟住讀", text: "跟住片假名注音同讀音，大聲讀出嚟。" },
];

const terms = [
  {
    name: "廣東話",
    description: "香港、澳門同廣東一帶使用嘅語言，語言學上稱為粵語，香港一般用繁體中文書寫。",
  },
  {
    name: "粵拼",
    description: "香港語言學學會粵語拼音方案嘅簡稱（Jyutping），用字母同聲調數字標示廣東話讀音。",
  },
  {
    name: "聲調",
    description: "廣東話音節嘅高低型態，粵拼用音節尾嘅數字1至6表示。",
  },
];

export default function ZhHkPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "FAQPage",
        inLanguage: "zh-HK",
        mainEntity: faqs.map((item) => ({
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
        name: "點樣查廣東話發音",
        inLanguage: "zh-HK",
        step: howtoSteps.map((step, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: step.name,
          text: step.text,
        })),
      },
      {
        "@type": "DefinedTermSet",
        name: "廣東話、粵拼、聲調詞彙表",
        inLanguage: "zh-HK",
        hasDefinedTerm: terms.map((term) => ({
          "@type": "DefinedTerm",
          name: term.name,
          description: term.description,
          inDefinedTermSet: "廣東話、粵拼、聲調詞彙表",
        })),
      },
    ],
  };

  return (
    <main lang="zh-HK" className="home-neon zh-hk-main">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <article className="zh-hk-article">
        <p className="home-kicker">廣東話 · 粵語 · 粵拼</p>
        <h1>廣東話（粵語）發音辭典</h1>
        <p>{definition}</p>

        <h2>點樣查廣東話發音</h2>
        <ol>
          {howtoSteps.map((step) => (
            <li key={step.name}>
              <strong>{step.name}</strong>
              {"："}
              {step.text}
            </li>
          ))}
        </ol>

        <h2>點樣查發音同翻譯</h2>
        <p>
          辭典會列出廣東話漢字、粵拼聲調，同埋方便日文使用者跟讀嘅片假名注音。需要意思嘅時候，可以對照日文翻譯。詞彙頁會逐個詞顯示讀音，方便核對口語讀法。
        </p>
        <p>
          如果你識日文，亦可以用日文版首頁輸入句子，睇廣東話寫法、讀音同翻譯。廣東話版就集中講辭典點樣幫你聽、睇、讀。
        </p>

        <h2>詞彙、測驗同診斷</h2>
        <p>
          詞彙表按場面分開，例如問候、飲食、出行。測驗會分開考意思同讀音，診斷就用一組題目睇你而家喺教材入面嘅位置。讀物會解釋例如「唔該」同「多謝」呢類日常分別。
        </p>
        <ul className="zh-hk-links">
          <li>
            <Link href="/">日本語版（広東語辞書）</Link>
          </li>
          <li>
            <Link href="/words">廣東話詞彙</Link>
          </li>
          <li>
            <Link href="/learn">廣東話學習</Link>
          </li>
          <li>
            <Link href="/quiz">廣東話測驗</Link>
          </li>
          <li>
            <Link href="/slang-kana">粵拼同片假名注音</Link>
          </li>
          <li>
            <Link href="/articles">廣東話讀物</Link>
          </li>
          <li>
            <Link href="/login">登入</Link>
          </li>
        </ul>

        <h2>常見問題</h2>
        {faqs.map((item) => (
          <section key={item.question}>
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          </section>
        ))}
      </article>
    </main>
  );
}
