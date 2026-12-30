"use client";

import { useEffect, useState } from "react";
import { phraseReading, readingLabel, toneVariants, type Dict, type WordReadings } from "@/lib/learn/reading";
import type { LearnItem } from "@/lib/learn/catalog";

let dictPromise: Promise<Dict> | null = null;
let wordPromise: Promise<WordReadings> | null = null;

function loadDict() {
  if (!dictPromise) {
    dictPromise = fetch("/slang-dict.json").then((response) => {
      if (!response.ok) throw new Error("辞書を読めませんでした");
      return response.json();
    });
  }
  return dictPromise;
}

function loadWords() {
  if (!wordPromise) {
    wordPromise = fetch("/slang-word-readings.json").then((response) => (response.ok ? response.json() : {})).catch(() => ({}));
  }
  return wordPromise;
}

export function useReadings() {
  const [dict, setDict] = useState<Dict | null>(null);
  const [words, setWords] = useState<WordReadings | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadDict(), loadWords()])
      .then(([nextDict, nextWords]) => {
        if (cancelled) return;
        setDict(nextDict);
        setWords(nextWords);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function read(item: LearnItem) {
    if (!dict || !words) return null;
    return phraseReading(item.hanzi, dict, words, item.japanese);
  }

  function soundLabel(item: LearnItem) {
    const reading = read(item);
    if (!reading?.ok) return null;
    return readingLabel(reading);
  }

  function variantsFor(item: LearnItem) {
    if (!dict || !words) return [];
    const reading = phraseReading(item.hanzi, dict, words, item.japanese);
    if (!reading.ok) return [];
    return toneVariants(reading.rows, dict).map(readingLabel);
  }

  return { ready: Boolean(dict && words), error, read, soundLabel, variantsFor };
}
