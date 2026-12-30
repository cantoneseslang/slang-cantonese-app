import type { Metadata } from "next";
import { Geist, Geist_Mono, IBM_Plex_Mono, Noto_Sans_HK, Noto_Sans_JP, Noto_Sans_TC } from "next/font/google";
import SiteFooter from "@/components/SiteFooter";
import {
  AUTHOR_NAME,
  AUTHOR_SAME_AS,
  FEATURE_LIST,
  HOME_TITLE,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  jsonLdScript,
} from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoJp = Noto_Sans_JP({
  variable: "--font-noto-jp",
  weight: ["500", "700", "900"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const notoHk = Noto_Sans_HK({
  variable: "--font-noto-hk",
  weight: ["400", "500", "700", "900"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const notoTc = Noto_Sans_TC({
  variable: "--font-noto-tc",
  weight: ["500", "700", "900"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  weight: ["500", "600"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: HOME_TITLE,
    template: "%s｜スラング式カントン語音れん",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "広東語",
    "粵語",
    "廣東話",
    "広東語辞書",
    "粵語辭典",
    "粵拼",
    "Jyutping",
    "広東語発音",
    "広東語翻訳",
    "香港",
    "Cantonese",
  ],
  applicationName: SITE_NAME,
  category: "education",
  manifest: "/manifest.webmanifest",
  verification: {
    google: "5FMcHewuF65ACKFBJ9sIPTBOywpjHM8yF3sEtqIxEkA",
    other: {
      "msvalidate.01": "E5D43F74025D6CE9FB723E5DE5AC5078",
    },
  },
  alternates: {
    canonical: "/",
    languages: {
      ja: "/",
      "zh-HK": "/zh-hk",
      "x-default": "/",
    },
    types: {
      "text/plain": "/llms.txt",
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [
      { url: "/icon.png", sizes: "180x180", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    alternateLocale: ["zh_HK"],
    url: "/",
    siteName: SITE_NAME,
    title: HOME_TITLE,
    description: SITE_DESCRIPTION,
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
    title: HOME_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: SITE_NAME,
      alternateName: ["音れん", "廣東話發音辭典"],
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      inLanguage: ["ja", "zh-HK"],
      author: {
        "@type": "Person",
        name: AUTHOR_NAME,
        sameAs: AUTHOR_SAME_AS,
      },
    },
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      alternateName: ["音れん", "廣東話發音辭典"],
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      inLanguage: ["ja", "zh-HK"],
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      featureList: FEATURE_LIST,
      author: {
        "@type": "Person",
        name: AUTHOR_NAME,
        sameAs: AUTHOR_SAME_AS,
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" data-theme="dark" suppressHydrationWarning style={{ colorScheme: "light" }}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: "try{var t=localStorage.getItem('home-theme');document.documentElement.setAttribute('data-theme',t==='light'?'light':'dark');}catch(e){}",
          }}
        />
        {/* モバイルデバッグ用: Erudaコンソール（開発環境のみ） */}
        {process.env.NODE_ENV === "development" && (
          <script src="https://cdn.jsdelivr.net/npm/eruda"></script>
        )}
        {process.env.NODE_ENV === "development" && (
          <script dangerouslySetInnerHTML={{ __html: "eruda.init();" }} />
        )}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=Noto+Sans+HK:wght@400;500;700;900&family=Noto+Sans+JP:wght@500;700;900&family=Noto+Sans+TC:wght@500;700;900&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${notoJp.variable} ${notoHk.variable} ${notoTc.variable} ${plexMono.variable} antialiased`}
      >
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
