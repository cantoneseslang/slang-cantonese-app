import type { MetadataRoute } from "next";
import { articles } from "@/lib/learn/articles";
import { genres, items } from "@/lib/learn/catalog";
import { SITE_URL } from "@/lib/seo";

const staticPaths: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/zh-hk", priority: 0.9, changeFrequency: "weekly" },
  { path: "/learn", priority: 0.8, changeFrequency: "weekly" },
  { path: "/words", priority: 0.9, changeFrequency: "weekly" },
  { path: "/lists", priority: 0.8, changeFrequency: "weekly" },
  { path: "/articles", priority: 0.7, changeFrequency: "weekly" },
  { path: "/quiz", priority: 0.7, changeFrequency: "weekly" },
  { path: "/diagnostic", priority: 0.6, changeFrequency: "monthly" },
  { path: "/ranking", priority: 0.5, changeFrequency: "daily" },
  { path: "/teachers", priority: 0.5, changeFrequency: "monthly" },
  { path: "/slang-kana", priority: 0.7, changeFrequency: "monthly" },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.6, changeFrequency: "monthly" },
  { path: "/cantonese", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.4, changeFrequency: "yearly" },
  { path: "/support", priority: 0.3, changeFrequency: "yearly" },
  { path: "/updates", priority: 0.4, changeFrequency: "monthly" },
  { path: "/legal/terms", priority: 0.3, changeFrequency: "yearly" },
  { path: "/legal/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/legal/tokusho", priority: 0.3, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = {
    ja: `${SITE_URL}/`,
    "zh-HK": `${SITE_URL}/zh-hk`,
    "x-default": `${SITE_URL}/`,
  };

  const pages: MetadataRoute.Sitemap = staticPaths.map((entry) => ({
    url: `${SITE_URL}${entry.path === "/" ? "" : entry.path}`,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
    ...(entry.path === "/" || entry.path === "/zh-hk" ? { alternates: { languages } } : {}),
  }));

  const articlePages: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${SITE_URL}/articles/${article.slug}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const listPages: MetadataRoute.Sitemap = genres.map((genre) => ({
    url: `${SITE_URL}/lists/${genre.id}`,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const wordPages: MetadataRoute.Sitemap = items.map((item) => ({
    url: `${SITE_URL}/words/${item.id}`,
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  return [...pages, ...articlePages, ...listPages, ...wordPages];
}
