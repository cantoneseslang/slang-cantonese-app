import { pickContextReadings } from "@/lib/slang-context-readings";
import { slangWordOverrides } from "@/lib/slang-word-overrides";

export type Reading = { jyutping: string; kana: string };
export type Dict = Record<string, Reading[]>;
export type WordReadings = Record<string, string[]>;
export type ReadingRow = { ch: string; kana: string; sound: string };

function isSkipped(ch: string) {
  if (/\s/u.test(ch)) return true;
  return /\p{P}|\p{S}/u.test(ch);
}

function charRow(dict: Dict, ch: string): ReadingRow {
  const readings = dict[ch];
  if (!readings?.length) return { ch, kana: ch, sound: ch };
  return { ch, kana: readings[0].kana, sound: readings[0].jyutping.replace(/\s+/g, "・") };
}

function readingRow(dict: Dict, ch: string, syllable: string): ReadingRow {
  const hit = dict[ch]?.find((item) => item.jyutping === syllable);
  if (!hit) return charRow(dict, ch);
  return { ch, kana: hit.kana, sound: syllable.replace(/\s+/g, "・") };
}

export function alignPhrase(text: string, dict: Dict, wordReadings: WordReadings, meaningHint = ""): ReadingRow[] {
  const map = new Map<string, string[]>();
  let maxLength = 2;
  for (const [word, syllables] of Object.entries(wordReadings)) {
    const length = Array.from(word).length;
    if (length < 2 || syllables.length !== length) continue;
    map.set(word, syllables);
    if (length > maxLength) maxLength = length;
  }

  const overrideKeys = Object.keys(slangWordOverrides).sort((a, b) => Array.from(b).length - Array.from(a).length);
  const chars = Array.from(text.normalize("NFKC"));
  const contextReadings = pickContextReadings(chars, meaningHint);
  const rows: ReadingRow[] = [];

  for (let i = 0; i < chars.length; ) {
    if (isSkipped(chars[i])) {
      i += 1;
      continue;
    }
    const rest = chars.slice(i).join("");
    const handKey = overrideKeys.find((item) => {
      const parts = slangWordOverrides[item];
      return rest.startsWith(item) && parts.length === Array.from(item).length;
    });
    let autoKey = "";
    let autoSyllables: string[] | undefined;
    const longest = Math.min(maxLength, chars.length - i);
    for (let length = longest; length >= 2; length -= 1) {
      const candidate = chars.slice(i, i + length).join("");
      const syllables = map.get(candidate);
      if (syllables) {
        autoKey = candidate;
        autoSyllables = syllables;
        break;
      }
    }
    const handLength = handKey ? Array.from(handKey).length : 0;
    const apply = (index: number, row: ReadingRow): ReadingRow => {
      const context = contextReadings.get(index);
      if (!context) return row;
      return { ch: row.ch, kana: context.kana, sound: context.jyutping };
    };
    if (handKey && handLength >= (autoSyllables?.length ?? 0)) {
      const keyChars = Array.from(handKey);
      slangWordOverrides[handKey].forEach((part, index) => {
        rows.push(apply(i + index, {
          ch: keyChars[index],
          kana: part.kana,
          sound: part.jyutping.replace(/\s+/g, "・"),
        }));
      });
      i += keyChars.length;
      continue;
    }
    if (autoSyllables) {
      autoSyllables.forEach((syllable, index) => {
        rows.push(apply(i + index, readingRow(dict, chars[i + index], syllable)));
      });
      i += autoKey.length > 0 ? Array.from(autoKey).length : autoSyllables.length;
      continue;
    }
    rows.push(apply(i, charRow(dict, chars[i])));
    i += 1;
  }
  return rows;
}

export function phraseReading(text: string, dict: Dict, wordReadings: WordReadings, meaningHint = "") {
  const rows = alignPhrase(text, dict, wordReadings, meaningHint);
  const ok = rows.length > 0 && rows.every((row) => row.sound !== row.ch);
  return {
    rows,
    ok,
    jyutping: rows.map((row) => row.sound).join(" "),
    kana: rows.map((row) => row.kana).join(" "),
  };
}

export function toneVariants(rows: ReadingRow[], dict: Dict) {
  const variants: { jyutping: string; kana: string }[] = [];
  rows.forEach((row, index) => {
    const match = row.sound.match(/^(.*?)([1-6])$/);
    if (!match) return;
    for (const tone of ["1", "2", "3", "4", "5", "6"]) {
      if (tone === match[2]) continue;
      const syllable = `${match[1]}${tone}`;
      const hit = dict[row.ch]?.find((item) => item.jyutping === syllable);
      const next = rows.map((item, itemIndex) => (
        itemIndex === index ? { ...item, sound: syllable, kana: hit?.kana ?? syllable } : item
      ));
      variants.push({
        jyutping: next.map((item) => item.sound).join(" "),
        kana: next.map((item) => item.kana).join(" "),
      });
    }
  });
  return variants;
}

export function readingLabel(reading: { jyutping: string; kana: string }) {
  return `${reading.jyutping}　${reading.kana}`;
}
