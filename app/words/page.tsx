"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { bands, items, plainJapanese } from "@/lib/learn/catalog";
import type { BandId } from "@/lib/learn/catalog";
import { jsonLdScript, SITE_URL } from "@/lib/seo";

const initialItems = items.slice(0, 80);

const itemListLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "広東語単語一覧",
  inLanguage: "ja",
  itemListElement: initialItems.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.hanzi,
    url: `${SITE_URL}/words/${item.id}`,
  })),
};

export default function WordsPage() {
  const [query, setQuery] = useState("");
  const [band, setBand] = useState<BandId | "all">("all");
  const shown = useMemo(() => items.filter((item) => {
    if (band !== "all" && item.band !== band) return false;
    const text = `${item.hanzi} ${plainJapanese(item.japanese)}`;
    return text.includes(query.trim());
  }).slice(0, 80), [query, band]);

  return (
    <LearnFrame>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(itemListLd) }}
      />
      <h1>単語</h1>
      <p className="lr-muted">{items.length}語。表示は80件まで。</p>
      <input type="search" value={query} placeholder="広東語か日本語" onChange={(event) => setQuery(event.target.value)} />
      <div className="lr-row">
        <button className="lr-chip" type="button" data-on={band === "all"} onClick={() => setBand("all")}>全部</button>
        {bands.map((item) => (
          <button key={item.id} className="lr-chip" type="button" data-on={band === item.id} onClick={() => setBand(item.id)}>{item.label}</button>
        ))}
      </div>
      <div className="lr-list">
        {shown.map((item) => (
          <Link className="lr-word" key={item.id} href={`/words/${item.id}`}>
            <b>{item.hanzi}</b>
            <span>{plainJapanese(item.japanese)}</span>
          </Link>
        ))}
      </div>
    </LearnFrame>
  );
}
