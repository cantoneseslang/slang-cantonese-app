# 発音データ

基準: [`docs/PRONUNCIATION_STANDARD.md`](../../docs/PRONUNCIATION_STANDARD.md)  
直し方: [`docs/PRONUNCIATION_CONVERSION.md`](../../docs/PRONUNCIATION_CONVERSION.md)

## 「辞書」はこれ

アプリが表示に使う字辞書は **`public/slang-dict.json`**。漢字 → 読みの配列。画面の粤拼／カタカナは、文脈・単語上書きが無いとき **先頭 `readings[0]`** を出す。

| 名前 | ファイル | 役割 |
| --- | --- | --- |
| 字辞書 | `public/slang-dict.json` | 字の読み。先頭が既定 |
| 単語帳 | `public/slang-word-readings.json` | 語だけ先頭と違うとき |
| 単語手書き | `lib/slang-word-overrides.ts` | `廁所` `係度` |
| 文脈 | `lib/slang-context-readings.ts` | `近` `行` |
| カタカナ対応 | `public/katakana_conversion_data.csv` | 音節→カタカナ。正は 3漢字有 |

29028 や Google ドライブの表は参照用。表示の辞書ではない。

## このフォルダ

| パス | 中身 |
| --- | --- |
| `pronunciation-conversion.json` | 変換表（綴り・文脈・先頭の台帳） |
| `words-hk/` | words.hk 公有領域 4 本の最新 |

### words-hk（2026-10-21 取得）

出典 [words.hk/faiman/analysis](https://words.hk/faiman/analysis/)。公有領域。credits to words.hk。

| ファイル | 何か | 件数 |
| --- | --- | --- |
| `charlist.json` | 字 → 粵拼と単語ヒット数 | 5,884 |
| `wordslist.json` | 語 → 読み | 62,635 |
| `charcount.json` | 字のコーパス回数 | 6,301 |
| `existingwordcount.json` | 語のコーパス回数（出た語だけ。頻出専用ではない） | 36,602 |

CSV は同じデータの表形式。`manifest.json` に取得日時。
