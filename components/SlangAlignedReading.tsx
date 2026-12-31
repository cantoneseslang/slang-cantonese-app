'use client';

import { useEffect, useMemo, useState } from 'react';
import { slangWordOverrides } from '../lib/slang-word-overrides';
import { pickContextReadings } from '../lib/slang-context-readings';

type Reading = { jyutping: string; kana: string };
type Dict = Record<string, Reading[]>;
type WordReadings = Record<string, string[]>;
type LiveOverride = { readings: Reading[]; japanese?: string | null };

let dictPromise: Promise<Dict> | null = null;
let wordPromise: Promise<WordReadings> | null = null;
let overridePromise: Promise<Record<string, LiveOverride>> | null = null;

function loadDict() {
  if (!dictPromise) {
    dictPromise = fetch('/slang-dict.json?v=20261116coi').then((response) => {
      if (!response.ok) throw new Error('辞書を読めませんでした');
      return response.json();
    });
  }
  return dictPromise;
}

function loadWordReadings() {
  if (!wordPromise) {
    wordPromise = fetch('/slang-word-readings.json?v=20261116fix')
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}));
  }
  return wordPromise;
}

function loadLiveOverrides() {
  if (!overridePromise) {
    overridePromise = fetch('/api/lookup-overrides')
      .then((response) => (response.ok ? response.json() : { overrides: [] }))
      .then((data) => {
        const map: Record<string, LiveOverride> = {};
        for (const row of data.overrides || []) {
          if (!row?.phrase || !Array.isArray(row.readings)) continue;
          map[row.phrase] = { readings: row.readings, japanese: row.japanese };
        }
        return map;
      })
      .catch(() => ({}));
  }
  return overridePromise;
}

function isSkipped(ch: string) {
  if (/\s/u.test(ch)) return true;
  return /\p{P}|\p{S}/u.test(ch);
}

function kanaParts(kana: string) {
  return kana.replaceAll('（', '(').replaceAll('）', ')').split(/([()])/);
}

function useSlangRows(text: string, meaningHint = '') {
  const [dict, setDict] = useState<Dict | null>(null);
  const [wordReadings, setWordReadings] = useState<WordReadings | null>(null);
  const [liveOverrides, setLiveOverrides] = useState<Record<string, LiveOverride>>({});

  useEffect(() => {
    let cancelled = false;
    loadDict()
      .then((data) => {
        if (!cancelled) setDict(data);
      })
      .catch(() => {
        if (!cancelled) setDict({});
      });
    loadWordReadings().then((data) => {
      if (!cancelled) setWordReadings(data);
    });
    loadLiveOverrides().then((data) => {
      if (!cancelled) setLiveOverrides(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const wordIndex = useMemo(() => {
    const map = new Map<string, string[]>();
    let maxLength = 2;
    for (const [word, syllables] of Object.entries(wordReadings ?? {})) {
      const length = Array.from(word).length;
      if (length < 2 || syllables.length !== length) continue;
      map.set(word, syllables);
      if (length > maxLength) maxLength = length;
    }
    return { map, maxLength };
  }, [wordReadings]);

  return useMemo(() => {
    if (!dict || !wordReadings) return [];
    const liveKeys = Object.keys(liveOverrides).sort((a, b) => Array.from(b).length - Array.from(a).length);
    const overrideKeys = Object.keys(slangWordOverrides).sort((a, b) => Array.from(b).length - Array.from(a).length);
    const charRow = (ch: string) => {
      const readings = dict[ch];
      if (!readings?.length) {
        return { ch, kana: ch, sound: ch, varies: false };
      }
      const kanas = new Set(readings.map((item) => item.kana));
      return {
        ch,
        kana: readings[0].kana,
        sound: readings[0].jyutping.replace(/\s+/g, '・'),
        varies: kanas.size > 1,
      };
    };
    const readingRow = (ch: string, syllable: string) => {
      const hit = dict[ch]?.find((item) => item.jyutping === syllable);
      if (!hit) return charRow(ch);
      return { ch, kana: hit.kana, sound: syllable.replace(/\s+/g, '・'), varies: false };
    };
    const chars = Array.from(text.normalize('NFKC'));
    const contextReadings = pickContextReadings(chars, meaningHint);
    const withContext = (
      index: number,
      row: { ch: string; kana: string; sound: string; varies: boolean }
    ) => {
      const context = contextReadings.get(index);
      if (!context) return row;
      return { ch: row.ch, kana: context.kana, sound: context.jyutping, varies: false };
    };
    const rows: { ch: string; kana: string; sound: string; varies: boolean }[] = [];
    for (let i = 0; i < chars.length; ) {
      if (isSkipped(chars[i])) {
        i += 1;
        continue;
      }
      const rest = chars.slice(i).join('');
      const liveKey = liveKeys.find((item) => {
        const parts = liveOverrides[item]?.readings || [];
        return rest.startsWith(item) && parts.length === Array.from(item).length;
      });
      const handKey = overrideKeys.find((item) => {
        const parts = slangWordOverrides[item];
        return rest.startsWith(item) && parts.length === Array.from(item).length;
      });
      let autoKey = '';
      let autoSyllables: string[] | undefined;
      const longest = Math.min(wordIndex.maxLength, chars.length - i);
      for (let length = longest; length >= 2; length -= 1) {
        const candidate = chars.slice(i, i + length).join('');
        const syllables = wordIndex.map.get(candidate);
        if (syllables) {
          autoKey = candidate;
          autoSyllables = syllables;
          break;
        }
      }
      const liveLength = liveKey ? Array.from(liveKey).length : 0;
      const handLength = handKey ? Array.from(handKey).length : 0;
      if (liveKey && liveLength >= (autoSyllables?.length ?? 0) && liveLength >= handLength) {
        const keyChars = Array.from(liveKey);
        liveOverrides[liveKey].readings.forEach((part, index) => {
          rows.push(withContext(i + index, {
            ch: keyChars[index],
            kana: part.kana,
            sound: part.jyutping.replace(/\s+/g, '・'),
            varies: false,
          }));
        });
        i += keyChars.length;
        continue;
      }
      if (handKey && handLength >= (autoSyllables?.length ?? 0)) {
        const keyChars = Array.from(handKey);
        slangWordOverrides[handKey].forEach((part, index) => {
          rows.push(withContext(i + index, {
            ch: keyChars[index],
            kana: part.kana,
            sound: part.jyutping.replace(/\s+/g, '・'),
            varies: false,
          }));
        });
        i += keyChars.length;
        continue;
      }
      if (autoSyllables) {
        autoSyllables.forEach((syllable, index) => {
          rows.push(withContext(i + index, readingRow(chars[i + index], syllable)));
        });
        i += autoKey.length > 0 ? Array.from(autoKey).length : autoSyllables.length;
        continue;
      }
      rows.push(withContext(i, charRow(chars[i])));
      i += 1;
    }
    return rows;
  }, [dict, liveOverrides, meaningHint, text, wordIndex, wordReadings]);
}

const bookmarkTextFont = '"PingFang HK", "Hiragino Sans", "Noto Sans CJK HK", "Noto Sans TC", sans-serif';

function BookmarkReadings({ phrase, meaningHint = '' }: { phrase: string; meaningHint?: string }) {
  const rows = useSlangRows(phrase, meaningHint);
  return (
    <>
      <span
        style={{
          fontFamily: '"Iowan Old Style", "Palatino Linotype", Palatino, "Yu Mincho", serif',
          fontSize: '0.95rem',
          lineHeight: 1.45,
          color: '#4b5563',
        }}
      >
        {rows.map((row, index) => (
          <span key={`${row.ch}-${index}`}>
            {index > 0 ? ' ' : ''}
            {kanaParts(row.kana).map((part, partIndex) =>
              part === '(' || part === ')' ? (
                <span key={partIndex} style={{ fontFamily: '"Avenir Next", "Hiragino Sans", "Helvetica Neue", sans-serif' }}>{part}</span>
              ) : (
                part
              )
            )}
          </span>
        ))}
      </span>
      <span
        style={{
          fontFamily: '"Avenir Next", "Hiragino Sans", sans-serif',
          fontSize: '0.95rem',
          lineHeight: 1.4,
          color: '#6b7280',
        }}
      >
        {rows.map((row) => row.sound).join(' ')}
      </span>
    </>
  );
}

export function SlangBookmarkRow({
  phrase,
  translation = '',
  source = 'cantonese',
  query = '',
}: {
  phrase: string;
  translation?: string;
  source?: 'cantonese' | 'japanese';
  query?: string;
}) {
  const japaneseLine = (source === 'japanese' && query.trim() && query.trim() !== phrase)
    ? query
    : translation;
  const textStyle = { fontFamily: bookmarkTextFont, fontSize: '0.95rem', lineHeight: 1.5, color: '#1d1d1f' };

  return (
    <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.15rem', width: '100%' }}>
      <span style={{ ...textStyle, fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.4 }}>{phrase}</span>
      <BookmarkReadings phrase={phrase} meaningHint={japaneseLine} />
      {japaneseLine ? <span style={textStyle}>翻訳：{japaneseLine}</span> : null}
    </span>
  );
}

export default function SlangAlignedReading({
  text,
  meaningHint = '',
  bookmarked = false,
  onToggleBookmark,
  showVariesNote = true,
  className = '',
}: {
  text: string;
  meaningHint?: string;
  bookmarked?: boolean;
  onToggleBookmark?: () => void;
  showVariesNote?: boolean;
  className?: string;
}) {
  const rows = useSlangRows(text, meaningHint);

  if (!rows.length) return null;
  const varies = rows.some((row) => row.varies);

  return (
    <div className={className ? `slang-reading ${className}` : 'slang-reading'}>
      <div className="reading-row">
        {onToggleBookmark && (
          <button
            type="button"
            className="bookmark-star"
            aria-pressed={bookmarked}
            aria-label="ブックマーク"
            onClick={onToggleBookmark}
            style={{ color: bookmarked ? '#f5c518' : '#c8c8c8' }}
          >
            {bookmarked ? '★' : '☆'}
          </button>
        )}
      <div className="aligned">
        {rows.map((row, index) => (
          <div className="chunk" key={`${row.ch}-${index}`}>
            <div className="unit">
              <div className="glyph">{row.ch}</div>
              <div className="kana">
                {kanaParts(row.kana).map((part, partIndex) =>
                  part === '(' || part === ')' ? (
                    <span key={partIndex} style={{ fontFamily: '"Avenir Next", "Hiragino Sans", "Helvetica Neue", sans-serif' }}>{part}</span>
                  ) : (
                    part
                  )
                )}
              </div>
              <div className="sound">{row.sound}</div>
            </div>
          </div>
        ))}
      </div>
      </div>
      {varies && showVariesNote && <p className="note">複数読みは先頭を連結しています</p>}
      <style jsx>{`
        .reading-row {
          display: flex;
          align-items: flex-start;
          gap: 0.15rem;
        }
        .bookmark-star {
          flex: 0 0 auto;
          width: 1.6rem;
          height: calc(26px * 1.3);
          margin: 0;
          padding: 0;
          border: none;
          background: transparent;
          cursor: pointer;
          font-size: 22px;
          line-height: 1;
          touch-action: manipulation;
        }
        .slang-reading {
          font-family: "Noto Sans JP", "Hiragino Sans", sans-serif;
          font-style: normal;
          color: var(--slang-ink, #1c1915);
        }
        .aligned {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-start;
          gap: 0.1rem 0.28rem;
        }
        .chunk { display: flex; align-items: flex-start; }
        .unit {
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .glyph {
          font-family: "Noto Sans HK", "Noto Sans TC", "Noto Sans JP", sans-serif;
          font-size: 26px;
          font-weight: 900;
          font-style: normal;
          line-height: 1.3;
          white-space: nowrap;
        }
        .kana {
          font-family: "Noto Sans JP", "Hiragino Sans", sans-serif;
          font-size: 18px;
          font-weight: 700;
          font-style: normal;
          line-height: 1.25;
          white-space: nowrap;
        }
        .sound {
          margin-top: 2px;
          color: var(--slang-dim, #6d6458);
          font-family: "IBM Plex Mono", ui-monospace, monospace;
          font-size: 15px;
          font-weight: 600;
          font-style: normal;
          line-height: 1.3;
          white-space: nowrap;
        }
        .note {
          margin: 6px 0 0;
          color: #6d6458;
          font-family: "Avenir Next", "Hiragino Sans", sans-serif;
          font-size: 12px;
        }
      `}</style>
    </div>
  );
}
