import dictJson from "@/public/slang-dict.json";
import wordJson from "@/public/slang-word-readings.json";
import { phraseReading, type Dict, type WordReadings } from "@/lib/learn/reading";

const dict = dictJson as Dict;
const words = wordJson as WordReadings;

export function readingFor(hanzi: string, japanese: string) {
  return phraseReading(hanzi, dict, words, japanese);
}
