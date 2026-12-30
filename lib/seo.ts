import type { Metadata } from "next";

export const SITE_URL = "https://slang-cantonese-app.vercel.app";
export const SITE_NAME = "スラング式カントン語音れん";
export const SITE_DESCRIPTION =
  "広東語（粵語・廣東話）の発音を粵拼とスラング式カタカナで引ける辞書です。単語やフレーズの音声、日本語翻訳、広東語クイズ・診断・単語帳を使い、香港の日常会話を声に出して覚えられます。粵拼が読めなくても、カタカナを見ながらその場で真似できます。";

export const HOME_TITLE = "広東語・粵語辞書｜スラング式カントン語音れん";

export const AUTHOR_NAME = "sakon hiroki スラング先生";

export const AUTHOR_SAME_AS = [
  "https://www.youtube.com/@cantoneseslang",
  "https://www.instagram.com/cantonese_slang",
  "https://www.threads.net/@cantonese_slang",
  "https://x.com/cantonese_slang",
];

export const FEATURE_LIST = [
  "広東語単語・フレーズの辞書検索",
  "粵拼（Jyutping）表記",
  "スラング式カタカナ表記",
  "音声再生",
  "日本語から広東語への翻訳と発音確認",
  "広東語から日本語への翻訳と発音確認",
  "広東語クイズ",
  "広東語診断",
  "単語帳",
  "読みもの",
];

export function pageMetadata({
  title,
  description,
  path,
  locale = "ja_JP",
  languages,
}: {
  title: string;
  description: string;
  path: string;
  locale?: "ja_JP" | "zh_HK";
  languages?: Record<string, string>;
}): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: path,
      ...(languages ? { languages } : {}),
    },
    openGraph: {
      type: "website",
      locale,
      alternateLocale: locale === "zh_HK" ? ["ja_JP"] : ["zh_HK"],
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: "広東語・粵語辞書｜スラング式カントン語音れん",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
  };
}

export const NOINDEX_METADATA: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export function noindexMetadata(path: string, title?: string): Metadata {
  return {
    ...NOINDEX_METADATA,
    ...(title ? { title } : {}),
    alternates: {
      canonical: path,
    },
  };
}

export function jsonLdScript(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
