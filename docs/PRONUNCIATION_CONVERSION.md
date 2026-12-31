# 発音の直し方と変換表

基準（何を正とするか）は [`PRONUNCIATION_STANDARD.md`](./PRONUNCIATION_STANDARD.md)。記事のルール書は [`SLANG_CANTONESE_RULEBOOK.md`](./SLANG_CANTONESE_RULEBOOK.md)。

表示の粤ピン／カタカナを、気づいた例外から規則にし、最後は変換表で固定する。音声（漢字だけ渡した Google TTS）が正しいときの先生になる。

変換表本体: [`data/pronunciation/pronunciation-conversion.json`](../data/pronunciation/pronunciation-conversion.json)

「辞書」は `public/slang-dict.json`。字の先頭 `readings[0]` が表示の既定。参照データは `data/pronunciation/`。

## 発音記号は複数系統ある。混ぜない

粵拼が基本。ただしデータによって書き方が違う。**正とする表を変えてはいけない。**

### 正（変えない）

1. **スラング式の音節とカタカナ**  
   `スラング先生広東語データー/広東語発音一覧表ースラング式変換.xlsx`  
   シート **`広東語発音一覧表3漢字有`**  
   粤拼音節（`aa` `ngo` `gong`）とカタカナ（`アー` `コ゚ー` `ゴーン(グ)`）の対応。ここが発音記号の正。編集禁止。
2. **字に付ける粵拼（LSHK）**  
   香港語言學學會の粵拼。声母 `ng`、韻尾 `-ng`、半母音 `j`、円唇 `yu/yun`、数字声調 1–6。  
   照合の正本は次の公開資料（下の「公開資料で正しい粵拼を見る」）。

`漢字一覧表29028.xlsx` の **H:J** はヘッダーが粤拼でも、LSHK ではない。`我` を `no5` と書く。スラング省略（`ng→n`、`-ng→-n`、`j→y`、`yun→yn`）。字の正としては使わない。C:G は Yale / 千島。

### 違う系統（正と混ぜない）

`漢字一覧表29028.xlsx` の列は系統が違う。

| 列 | 系統 | 例（哎 / 我 / 之 / 想） |
| --- | --- | --- |
| C:E | Yale式 | aai / ngo5 / ji / jeung |
| F:G | 千島式 | ai・āi、`我` は `no5`、öü öng ü |
| H:J | スラング省略粤拼 | aai1 / no5 / zi1 / zoeng2 |

千島→粤拼韻母の置き換え（同じ音、書き方だけ違う）:

| 千島 | 粤拼 H |
| --- | --- |
| a / ā | aa |
| āi āu ām ān āng āp āt āk | aai aau aam aan aang aap aat aak |
| öü | eoi |
| ön öt | eon oet |
| öng ök | oeng oek |
| ü ün üt | yu yn yut |

Yale→粤拼 頭子音:

| Yale | 粤拼 J |
| --- | --- |
| ch | c |
| j（之・中） | z |
| ng | 29028のJでは n（`ngo5`→`no5`）。3漢字有では ng のまま（`ngo`） |

Yale `jeung/seui/eun` は粤拼 `zoeng/seoi/eon`。

### スラング式粤拼と LSHK 粤拼

3漢字有の音節は LSHK と同じ（`ngo` `gong` `jyu` `syun`）。ずれるのは 29028 J と、いまの `slang-dict.json` の綴り。

| 音 | LSHK / 3漢字有 | 29028 J / 旧辞書 / いまの辞書 |
| --- | --- | --- |
| 我 | `ngo5` / `コ゚ー` | `no5`（旧）。いまは `ngo5` |
| 牙 | `ngaa4` / `ンアー` | `naa4` になりがち |
| 魚 | `jyu4` / `ユー` | `yu4` |
| 人 | `jan4` | `yan4`（Yale の y） |
| 一 | `jat1` | `yat1` |
| 算 | `syun` | `syn1` |
| 講 | `gong2` / `ゴーン(グ)` | `gon2`（韻尾 g を落としている） |
| 剛 | `gong` | `gon` と混同しない（乾は `gon`） |
| 声母なしの ng | シートに `ng` | `nng5` |

`ノー` は 3漢字有では **挪 `no`**。我ではない。

1992『常用字廣州話讀音表』（4760字が辞書と重なる）との差:

| 種類 | 件数 | 中身 |
| --- | --- | --- |
| 同じ | 3600 | 綴りも読みも一致 |
| 綴り `y`→`j` | 404 | `yan4` / `yat1` / `yu4`。音は同じ |
| 先頭が別スロット | 256 | 正しい読みは 2 番目以降にある |
| 読みそのもの | 235 | `鐵 ti3`→`tit3`、`年 ni4`→`nin4`、`國 gok3`→`gwok3` |
| 声調だけ | 163 | 文白・変調の差が多い |
| 韻尾 `-ng` の g 落ち | 55 | `講 gon2`→`gong2`、`工 gun1`→`gung1` |
| 綴り `yn`→`yun` | 47 | `串 cyn3`→`cyun3` |

アプリの `katakana_conversion_data.csv` は正とずれることがある（`ngo` が `ンォー`、入声が `バー(プ)`）。カタカナを直すときは 3漢字有を正にする。3漢字有は編集しない。

### 公開資料で正しい粵拼を見る

どちらも **すでに粵拼に直してある**。原書の Yale / ILE / IPA を辞書に入れてはいけない。

#### 1. [粵音資料集叢](https://github.com/jyutnet/cantonese-books-data)

字単位の典籍 23 種（18世紀〜2004）。JSON の欄は `粵拼讀音`。原書は教院方案や IPA でも、電子化のときに粵拼へ変換済み。

字の既定読みを見るのはこの 2 冊だけ。古い本は異読の歴史用。

| 本 | 何か | `我` |
| --- | --- | --- |
| **1992 常用字廣州話讀音表** | 香港教育署。4761 常用字の「建議讀音」。教室の朗読用。口語俗音は意図的に外す | **ngo5** |
| **2004 廣州話正音字典** | 粵港澳の審音。文／白を分ける | **ngo5** |
| 1941 粵音韻彙 | 黃錫凌。後世の辞書の底 | 電子化は粵拼 |
| 1988 廣州話標準音字彙 | 廣州寄り。香港の円唇 `gw` が落ちることがある | 電子化は粵拼 |

1992 の標記: `建議`（教室の正）/ `語`（口語）/ `俗` / `古`。2004 の標記: `文` / `白` / `又` / `俗` / `舊`。

スラング先生は口語なので、1992 の建議で先頭を全部入れ替えない。`請` は建議 `cing2`、口語は `ceng2`。`聽` は文 `ting1`、白 `teng1`。

#### 2. [粵語辭叢 jyutjyu.com](https://jyutjyu.com/)

語単位。11 典、約 27 万条。API `https://jyutjyu.com/api/search?q=` の `phonetic.jyutping` が粵拼。

香港・廣州だけ使う。他方言は入れない。

| 使う | ID / 地域 | `我` |
| --- | --- | --- |
| 粵典 words.hk | `hk-cantowords` / HK | **ngo5** |
| 維基辭典 | `wiktionary-cantonese` / YUE | **ngo5** |
| 廣州方言詞典 | `gz-dialect` / GZ | **ngo5** |
| 廣州話詞典・分類・現代・俗語・辭源 | GZ | 香港と同じことが多い |

| 使わない | 理由 | `我` |
| --- | --- | --- |
| 欽州粵拼 | 欽州白話。声調体系が違う | ngo2 |
| 开平方言 | 開平。文白が別 | ngo5 / ngoi1 / ngoi5 |
| 台山話英文字典 | 台山ローマ字を粵拼に寄せたもの | 別音 |

出版辞書は研究用。商用アプリに本文を取り込まない。words.hk は Non-Commercial。維基は CC BY-SA。

### 基準字（LSHK。1992 / 2004 / 辭叢 HK・GZ が一致）

| 字 | 正しい粵拼 | 備考 | いまの辞書先頭 |
| --- | --- | --- | --- |
| 我 | **ngo5** | 声母 `ng`。`no5` は省略綴り。`o5` は口語で ng ごと落ちた音 | ngo5 |
| 識 | **sik1** | `zi3` は古／記載 | sik1 |
| 食 | **sik6** | `zi6` は養う、`ji6` は人名 | sik6 |
| 牙 | **ngaa4** | | ngaa4 |
| 魚 | **jyu4** | `yu4` は Yale の y | jyu4 |
| 清 | **cing1** | | cing1 |
| 係 | **hai6** | | （確認済み系統） |
| 講 | **gong2** | `gon2` は韻尾 g 落ち | gong2 |
| 鐵 | **tit3** | `ti3` は誤り | tit3 |
| 愛 | **oi3** | 1992/2004/粵典は oi3。3漢字有は `ngoi`。先頭は `ngoi3` のまま | ngoi3 |
| 近 | gan6 文 / **kan5** 白 | 文脈ルール。1992 建議は gan6、語は kan5 | gan6 |
| 行 | hang4 走 / hong4 業 / hang6 操行 / haang4 又 | 文脈ルール。先頭を多数決しない | haang4 |
| 請 | cing2 文 / **ceng2** 白 | 口語は ceng2 でよい | ceng2 |
| 會 | wui6 見／wui5 できる / kui2 会計 | 先頭は日常 wui6。kui2 は会計 | wui6 |
| 度 | dou6 場所 / dok6 計量 | `係度` は dou6 | dou6 |
| 聽 | ting1 文 / **teng1** 白 / ting3 任憑 | 口語は teng1 | teng1 |
| 嚟 | **lai4** | 粵典は lai4:lei4。lai2 は変調 | lai4 |

`我` は資料がずれているのではなく、29028 J と旧辞書が LSHK を省略していた。典籍・辭叢・3漢字有はすべて `ngo5`。

### 学術方案は35以上ある。見るのはこれだけ

香港の調査ではローマ字が35種以上ある。目的が違うので記号も違う。このプロジェクトが正とするのは上の2表。他は「別系統」として読む。

| 方案 | 誰向け | 声調 | 早 [tsou] | 也 [j] | 心/三 | 靴/去 |
| --- | --- | --- | --- | --- | --- | --- |
| **粵拼 Jyutping**（基本） | 学術・IT・今の辞書 | 数字 1-6 | zou2 | j | sam1 / saam1 | hoe1 / heoi3 |
| **Yale** | 英語話者の旧教材 | 記号 + 低調の h | jóu | y | sām / sāam | 両方 eu |
| **劉錫祥 Sidney Lau** | 旧港大・政府ローマ字に近い | 上付き数字 | jou | y | | eu / 一部 u |
| **ILE** | 香港教育局・考评局 | 数字 | dzou | j | aa/a | oe / eo |
| **黃錫凌** | 1941『粤音韻彙』 | 記号 | dz | j | a / ɐ | œ / ɵ |
| **廣州話拼音** | 大陸 | 数字・記号 | z | y | a / e | ê |
| **IPA** | 研究 | [˥] など | [tsou˧˥] | [j] | [sɐm] / [saːm] | [hœː] / [hɵy] |

声母の読み替え（同じ音）:

| IPA | 粵拼 | Yale / 劉 | ILE / 黃 | 廣州 |
| --- | --- | --- | --- | --- |
| [ts] | z | j | dz | z |
| [tsʰ] | c | ch | ts | c |
| [j] | j | y | j | y |
| [kʷ] [kʷʰ] | gw kw | gw kw | gw kw | gu ku |

韻母で混同しやすいもの:

- 長短 a: 粵拼だけ `aa` / `a` がはっきり。Yale は文脈、黃は `a` / `ɐ`、廣州は `a` / `e`
- 円唇: 粵拼は `oe` と `eo` を分ける。Yale は両方 `eu`。劉も粗い
- 書: 粵拼 `yu`、劉 `ue`、ILE/黃 `y`、廣州 `ü`

千島式は上表の学術35種の外で、29028 の F:G。長音にバー、円唇にウムラウトを使う。

このアプリに入れる綴りは **粵拼（数字声調、z/c、aa/a、oe/eo）**。Yale の `ch/j/eu/h`、劉の上付き、ILE の `dz`、廣州の `ê/ü` は辞書に入れない。変換してから入れる。

## 画面はどう出しているか

`SlangAlignedReading` は次の順で読む。上にあるほど強い。

1. **文脈** `lib/slang-context-readings.ts`（今は `近` `行`）
2. **単語手書き** `lib/slang-word-overrides.ts`（`廁所` `係度`）
3. **単語帳** `public/slang-word-readings.json`（words.hk から作る。先頭と違う語だけ）
4. **字の先頭** `public/slang-dict.json` の `readings[0]`

単語に無い `我唔識講日文` の `識` は 4 に落ちる。だから先頭が `zi3` だと `ジィー` になる。

音声 API は `近` `行` 以外に `<phoneme>` を付けない。漢字だけ渡した音が正しい。

## 直し方の優先

| 種類 | いつ使う | 書き先 |
| --- | --- | --- |
| 綴り | `ngo5→no5` のような一括の壊れ | `scripts/restore-ng-initials.py` → 辞書 |
| 先頭入れ替え | その字は普段これ、別読みは稀 | 辞書の先頭 + 変換表 `firstReading` |
| 単語 | その語のときだけ | `slang-word-overrides.ts` + 変換表 `word` |
| 文脈 | 同じ字が文で分かれる | `slang-context-readings.ts` + 変換表 `context` |

`slang-word-readings.json` で多数決してはいけない。先頭と違う語しか入っていない。

全文の音で `gan6/kan5` や `hang4/hong4` は区別できない。近い読みは文脈ルールにする。

## いま入っている規則

### 綴り

- `ng` 初頭は落とさない。`我` は `ngo5`。`ノー` は不可。3漢字有のカタカナは `コ゚ー`。
- 香港の口語で落ちるのは `ng` 全体（`o5`）で、`no5` ではない。
- 韻尾 `-ng` の g を落とさない。`講` は `gong2`。`gon` は乾。
- Yale の `y` を粵拼の `j` に戻す。`人` は `jan4`、`一` は `jat1`、`魚` は `jyu4`。
- `yn` は `yun`。`串` は `cyun3`。
- `愛` の先頭 `ngoi3` を単語帳の `oi3` に戻さない（3漢字有が `ngoi`）。

### 文脈（例外）

- `近` `kan5` 距離（好近、近便、最近嘅地鐵站、一番近い）
- `近` `gan6` 時間（我最近好忙、最近嘅新聞、附近、単語の最近）
- `行` `hang4` 一緒に行く（我哋一齊同行、同行去旅行）
- `行` `hong4` 同業者（佢係我同行、同行嘅人）

### 先頭（2026-10-21）

音声または単語帳 90% 以上で入れ替えた。代表だけ書く。全部は変換表。

| 字 | 旧 | 新 | カタカナ |
| --- | --- | --- | --- |
| 我 | no5 | ngo5 | ンォー |
| 識 | zi3 | sik1 | セッ(ク) |
| 清 | ceng1 | cing1 | チェン(グ) |
| 食 | zi6 | sik6 | セッ(ク) |
| 身 | gyn1 | san1 | |
| 過 | gwo1 | gwo3 | |
| 打 | daa1 | daa2 | |
| 可 | hak1 | ho2 | |
| 紅 | gun1 | hung4 | |
| 石 | daam3 | sek6 | |
| 屎 | hei1 | si2 | |
| 戲 | fu1 | hei3 | |
| 神 | san1 | san4 | |
| 教 | gaau1 | gaau3 | |
| 還 | syn4 | waan4 | |
| 的 | di1 | dik1 | |
| 區 | aau1 | keoi1 | |
| 內 | naap6 | noi6 | |
| 足 | zeoi3 | zuk1 | |
| 錯 | cok3 | co3 | |

`近` `行` の先頭は多数決で動かさない。

## 気づいた例外の入れ方

1. 変換表に 1 行足す。`kind` は `context` / `word` / `first` / `spelling`。
2. 実装する。
   - 文で分かれる → `slang-context-readings.ts` に条件。`scripts/check-near-readings.ts` に例を足す。
   - その語だけ → `slang-word-overrides.ts`
   - 普段はこれ → 辞書のその字の先頭を入れ替える
   - `ng` がまた落ちた → `restore-ng-initials.py` を再実行
3. カタカナは `public/katakana_conversion_data.csv` から取る。勝手に作らない。
4. gold 音声に `<phoneme>` を付けない。

例: 「`聽` は文では `teng1`、一字だけ Google が `ting3` と言う」→ 単語・文は `teng1` を残す。一字の多数決で先頭を変えない。

## 定期チェック

本番キーが要る。値は出さない。

```bash
npx vercel env pull /tmp/slang-tts.env --environment=production --yes --scope kirii
python3 scripts/restore-ng-initials.py
python3 scripts/match-readings-from-tts.py --apply-majority --verify-everyday --skip-cases
npx tsx scripts/check-near-readings.ts
```

`--apply-first` は確認してから付ける。`近` `行` `愛` はスクリプト側で除外済み。

単語帳を更新したあと:

```bash
python3 scripts/build-slang-word-readings.py
```

## 変換表の形

`data/pronunciation/pronunciation-conversion.json`

- `priority` 画面の優先順
- `spelling` 一括の綴り
- `context` 文で分かれる字
- `word` 語だけの上書き
- `firstReading` 字の既定読み。`was` は直す前
- `doNot` やってはいけないこと
- `sources` 公開資料。字は 1992/2004、語は辭叢の HK/GZ。欽州・開平・台山は使わない

あとでアプリがこの表を直接読む。今は人とスクリプトの台帳。行を足すときは実装も同じコミットにする。

1992 建議で先頭を一括置換しない。教室用で、口語俗音を外している。綴りの点検と、辞書に無い読みの確認に使う。

## 触らないもの

- `発音チェックツール/frozen/red-contour.js`
- `発音チェックツール/frozen/tone-heights.js`
- `touchAction: none` / `handleMobileMicPress`
- ログイン・Turnstile・middleware の残り物
