import { items, plainJapanese, quizItems as catalog, shiftBand, type BandId, type LearnItem } from "@/lib/learn/catalog";

export type QuestionKind = "meaning" | "sound";

export type BuiltQuestion = {
  itemId: string;
  prompt: string;
  kind: QuestionKind;
  choices: { key: string; label: string }[];
  answerKey: string;
};

const conflicts: Record<string, string[]> = {
  唔該: ["多謝"],
  多謝: ["唔該"],
};

export function shuffle<T>(list: T[]): T[] {
  return shuffleWith(list, Math.random);
}

function shuffleWith<T>(list: T[], rand: () => number): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export function hashSeed(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(list: T[], seed: number): T[] {
  return shuffleWith(list, mulberry32(seed));
}

export function dailyDeck(pool: LearnItem[], day: string, count: number) {
  return seededShuffle(pool, hashSeed(`deck:${day}`)).slice(0, Math.min(count, pool.length));
}

export function questionSeed(day: string, itemId: string) {
  return hashSeed(`q:${day}:${itemId}`);
}

function usable(correct: LearnItem, item: LearnItem) {
  if (item.id === correct.id || item.hanzi === correct.hanzi) return false;
  if (plainJapanese(item.japanese) === plainJapanese(correct.japanese)) return false;
  return !(conflicts[correct.hanzi] ?? []).includes(item.hanzi);
}

export function makeMeaningQuestion(correct: LearnItem, seed?: number): BuiltQuestion | null {
  const mix = <T>(list: T[]) => shuffleWith(list, seed == null ? Math.random : mulberry32(seed));
  const picked: LearnItem[] = [];
  const buckets = [
    items.filter((item) => usable(correct, item) && item.genres.some((genre) => correct.genres.includes(genre))),
    catalog.filter((item) => usable(correct, item) && item.band === correct.band),
    catalog.filter((item) => usable(correct, item)),
  ];
  for (const bucket of buckets) {
    for (const item of mix(bucket)) {
      if (picked.some((choice) => plainJapanese(choice.japanese) === plainJapanese(item.japanese) || choice.hanzi === item.hanzi)) continue;
      picked.push(item);
      if (picked.length === 3) break;
    }
    if (picked.length === 3) break;
  }
  if (picked.length < 3) return null;
  const choices = mix([
    { key: correct.id, label: plainJapanese(correct.japanese) },
    ...picked.map((item) => ({ key: item.id, label: plainJapanese(item.japanese) })),
  ]);
  return { itemId: correct.id, prompt: correct.hanzi, kind: "meaning", choices, answerKey: correct.id };
}

export function makeHeardQuestion(correct: LearnItem, seed?: number): BuiltQuestion | null {
  const mix = <T>(list: T[]) => shuffleWith(list, seed == null ? Math.random : mulberry32(seed));
  const siblings = items.filter((item) => item.id !== correct.id && item.hanzi !== correct.hanzi && item.genres.some((genre) => correct.genres.includes(genre)));
  const picked = mix(siblings).slice(0, 3);
  if (picked.length < 3) return null;
  const choices = mix([
    { key: correct.id, label: correct.hanzi },
    ...picked.map((item) => ({ key: item.id, label: item.hanzi })),
  ]);
  return { itemId: correct.id, prompt: correct.hanzi, kind: "sound", choices, answerKey: correct.id };
}

export function makeSoundQuestion(
  correct: LearnItem,
  labelOf: (item: LearnItem) => string | null,
  variants: string[]
): BuiltQuestion | null {
  const answer = labelOf(correct);
  if (!answer) return null;
  const labels: string[] = [];
  const siblings = shuffle([
    ...items.filter((item) => item.genres.some((genre) => correct.genres.includes(genre))),
    ...catalog,
  ])
    .filter((item) => item.id !== correct.id)
    .map((item) => labelOf(item))
    .filter((label): label is string => Boolean(label && label !== answer));
  for (const label of [...siblings, ...shuffle(variants)]) {
    if (!label || label === answer || labels.includes(label)) continue;
    labels.push(label);
    if (labels.length === 3) break;
  }
  if (labels.length < 3) return null;
  return {
    itemId: correct.id,
    prompt: correct.hanzi,
    kind: "sound",
    choices: shuffle([{ key: answer, label: answer }, ...labels.map((label) => ({ key: label, label }))]),
    answerKey: answer,
  };
}

export function nextBand(bandId: BandId, correct: boolean, streak: number) {
  if (!correct) return { bandId: shiftBand(bandId, -1), streak: 0 };
  if (streak + 1 >= 2) return { bandId: shiftBand(bandId, 1), streak: 0 };
  return { bandId, streak: streak + 1 };
}

export function chooseItem(pool: LearnItem[], bandId: BandId, adaptive: boolean, avoid: Set<string>) {
  const fresh = pool.filter((item) => !avoid.has(item.id));
  const bag = fresh.length ? fresh : pool;
  if (!bag.length) return null;
  if (!adaptive) return shuffle(bag)[0];
  const preferred = bag.filter((item) => item.band === bandId);
  return shuffle(preferred.length ? preferred : bag)[0];
}
