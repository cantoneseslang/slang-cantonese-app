#!/usr/bin/env python3
"""同じ表記で読みが分かれる語を先に拾う。

最近は words.hk では zeoi3 gan6 しか無い。字の別読み kan5 は単語に出てこない。
そういう「単語では一択、文で分かれる」事例と、
同じ単語に別読みが並んでいる事例を出す。
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DICT_PATH = ROOT / "public" / "slang-dict.json"
CSV_PATH = Path(
    "/Users/sakonhiroki/Library/CloudStorage/GoogleDrive-bestinksalesman@gmail.com"
    "/マイドライブ/スラング先生広東語データー/wordslist (2).csv"
)
TONE = re.compile(r"^[a-z]+[1-6]$")
# 学習でよく出る破音。同じ字が文で読みを変える候補。
WATCH = set("近長行樂中好教還正重為看聽說會處量少乾傳便倒散數朝空種著要覺調過更差率樂樂")

SPELL = {
    frozenset(pair)
    for pair in (
        ("lei", "lai"),
        ("nei", "lei"),
        ("hak", "haak"),
        ("cak", "caak"),
        ("kap", "kaap"),
        ("gat", "gaat"),
        ("cyu", "ceoi"),
    )
}


def is_spelling(left: str, right: str) -> bool:
    if left[-1] != right[-1]:
        return False
    a, b = left[:-1], right[:-1]
    if frozenset((a, b)) in SPELL:
        return True
    return a.replace("aa", "a") == b.replace("aa", "a")


def parse_words() -> dict[str, list[tuple[str, ...]]]:
    rows: dict[str, list[tuple[str, ...]]] = defaultdict(list)
    for line in CSV_PATH.read_text(encoding="utf-8").splitlines()[1:]:
        parts = line.split(",")
        word = parts[0]
        chars = list(word)
        if not (2 <= len(chars) <= 4):
            continue
        seen: set[tuple[str, ...]] = set()
        for raw in parts[1:]:
            syllables = tuple(raw.strip().split())
            if len(syllables) != len(chars) or not all(TONE.match(item) for item in syllables):
                continue
            if syllables in seen:
                continue
            seen.add(syllables)
            rows[word].append(syllables)
    return rows


def meaning_diffs(word: str, readings: list[tuple[str, ...]]) -> list[tuple[str, str, str]]:
    diffs: list[tuple[str, str, str]] = []
    chars = list(word)
    for index, left in enumerate(readings):
        for right in readings[index + 1 :]:
            for pos, (a, b) in enumerate(zip(left, right)):
                if a == b or is_spelling(a, b):
                    continue
                diffs.append((chars[pos], a, b))
    return diffs


def main() -> None:
    dictionary = json.loads(DICT_PATH.read_text(encoding="utf-8"))
    words = parse_words()

    print("## 同じ単語に別読みがある（綴りゆれ以外）")
    same_word = []
    for word, readings in words.items():
        if len(readings) < 2:
            continue
        diffs = meaning_diffs(word, readings)
        if not diffs:
            continue
        if not any(char in WATCH for char, _, _ in diffs):
            continue
        same_word.append((word, readings, diffs))
    same_word.sort(key=lambda item: (len(item[0]), item[0]))
    for word, readings, diffs in same_word[:80]:
        shown = " | ".join(" ".join(item) for item in readings[:3])
        print(f"{word}\t{shown}\t{diffs[:3]}")
    print(f"count {len(same_word)}")

    print("\n## 単語は一択、字には別読みがある（最近タイプ）")
    hidden = []
    for word, readings in words.items():
        if len(readings) != 1:
            continue
        chars = list(word)
        syllables = readings[0]
        if any(char not in WATCH for char in chars):
            continue
        for char, syllable in zip(chars, syllables):
            if char not in WATCH:
                continue
            known = {item["jyutping"] for item in dictionary.get(char, [])}
            others = sorted(item for item in known if item != syllable)
            if len(known) < 2 or not others:
                continue
            hidden.append((word, " ".join(syllables), char, syllable, others))
    hidden.sort(key=lambda item: (item[2], len(item[0]), item[0]))
    for word, reading, char, used, others in hidden[:80]:
        print(f"{word}\t{reading}\t{char}={used} also {','.join(others)}")
    print(f"count {len(hidden)}")


if __name__ == "__main__":
    main()
