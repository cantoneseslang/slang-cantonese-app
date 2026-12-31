# スラング式広東語 発音表記の基準

直し方の手順は [`PRONUNCIATION_CONVERSION.md`](./PRONUNCIATION_CONVERSION.md)。台帳は [`data/pronunciation/pronunciation-conversion.json`](../data/pronunciation/pronunciation-conversion.json)。参照データは [`data/pronunciation/`](../data/pronunciation/README.md)。

「辞書」は `public/slang-dict.json`。先頭が既定の表示読み。

この文書は **何を正とするか** だけ。

## 一言

画面に出すのは **LSHK 粵拼 + スラング式カタカナ**。口語を先に取る。記号の表は変えず、字の読みは公開の粵拼資料で確かめる。

## 正は二つ。混ぜない

| 層 | 正 | ファイル | 変える |
| --- | --- | --- | --- |
| 音節とカタカナ | スラング式 | `広東語発音一覧表ースラング式変換.xlsx` の **`広東語発音一覧表3漢字有`** | しない |
| 字・語のローマ字 | LSHK 粵拼 | 1992 讀音表、2004 正音字典、words.hk の charlist / wordslist | 辞書側だけ直す |

3漢字有の音節は LSHK と同じ書き（`ngo` `gong` `jyu` `syun`）。カタカナの例は `我=コ゚ー`、`剛=ゴーン(グ)`、`挪=ノー`。

アプリの `katakana_conversion_data.csv` は正とずれる（`ngo` が `ンォー`）。カタカナを直すときは 3漢字有へ戻す。3漢字有は編集しない。

## 粵拼の書き方（LSHK）

数字声調 1–6。`z/c`。長短は `aa/a`。円唇は `oe/eo` と `yu/yun`。

| 規則 | 正 | 誤り・省略 |
| --- | --- | --- |
| 声母 `ng` を残す | 我 **ngo5** | no5。`ノー` は挪 |
| 口語で落ちるのは ng ごと | o5 | no5 ではない |
| 韻尾 `-ng` の g を残す | 講 **gong2** | gon2。`gon` は乾 |
| `j` であって `y` ではない | 人 **jan4**、一 **jat1**、魚 **jyu4** | yan4、yat1、yu4 |
| `yun` であって `yn` ではない | 串 **cyun3**、算 **syun3** | cyn3、syn3 |

Yale（`ch/y/eu`）、劉（上付き数字）、ILE（`dz`）、廣州（`ê/ü`）、千島（バー・ウムラウト）は辞書に入れない。粵拼へ直してから入れる。

## 口語を先に取る

スラング先生は教室の朗読表ではない。

- 文と白が分かれる字は、**白（口語）を既定**にしてよい。`請 ceng2`、`聽 teng1`、`近` の距離は `kan5`
- 1992『常用字廣州話讀音表』の建議は教室用。口語俗音を外している。綴りの点検に使う。先頭の一括置換には使わない
- 2004『廣州話正音字典』は文／白の切り分けを見る
- `愛` だけ例外。公開資料は `oi3` でも、3漢字有が `ngoi` なので先頭は **ngoi3** のまま

## 画面の優先

上にあるほど強い。

1. 文脈（今は `近` `行`）
2. 単語の手書き（`廁所` `係度`）
3. 単語帳（語だけ、先頭と違うとき）
4. 字の先頭（`slang-dict.json` の `readings[0]`）

近い読み（`gan6/kan5`、`hang4/hong4`）は全文音声では区別できない。文脈ルールにする。多数決で先頭を動かさない。

gold 音声は漢字だけ渡す。`<phoneme>` を付けない。

## 照合する資料

| 使う | 何か | 使わない理由がないもの |
| --- | --- | --- |
| words.hk [charlist](https://words.hk/faiman/analysis/charlist/) / [wordslist](https://words.hk/faiman/analysis/wordslist/) | 字→粵拼、語→粵拼。公有領域。最新は `data/pronunciation/words-hk/` | |
| words.hk [existingwordcount](https://words.hk/faiman/analysis/existingwordcount/) | コーパスに出た語の回数。頻出だけではない | |
| 1992 讀音表 | 教室の建議。綴り点検 | 先頭の一括置換 |
| 2004 正音字典 | 文／白 | |
| 辭叢 API の HK/GZ | 他辞書の粵拼確認 | 本文を商用に取り込まない |

使わない、または正にしない:

| 資料 | 理由 |
| --- | --- |
| 29028 の H:J | ヘッダーは粤拼だが省略（我 `no5`、講 `gon`、魚 `yu`） |
| 29028 の C:G | Yale / 千島 |
| 欽州・開平・台山 | 別方言 |
| 辭叢の出版辞書本文 | 研究・デモ専用 |
| 粵典の釋義本文 | Non-Commercial。集計 4 本は公有領域 |

## 基準字

| 字 | 正 | いまの先頭 | 扱い |
| --- | --- | --- | --- |
| 我 | **ngo5** / コ゚ー | ngo5 | 省略 `no5` は不可 |
| 識 | **sik1** | sik1 | zi3 は古／記載 |
| 食 | **sik6** | sik6 | |
| 牙 | **ngaa4** | ngaa4 | |
| 清 | **cing1** | cing1 | |
| 魚 | **jyu4** | jyu4 | 綴り済み |
| 講 | **gong2** | gong2 | 綴り済み |
| 鐵 | **tit3** | tit3 | 直し済み |
| 愛 | ngoi3 | ngoi3 | 3漢字有を残す |
| 近 | 距離 kan5 / 時間 gan6 | 文脈 | 多数決しない |
| 行 | 歩く hang4 / 業 hong4 | 文脈 | 多数決しない |
| 請 | 口語 **ceng2** | ceng2 | 文は cing2 |
| 聽 | 口語 **teng1** | teng1 | 文は ting1 |
| 會 | 日常 **wui6** / wui5 | wui6 | kui2 は会計 |
| 度 | 場所 **dou6** | dou6 | 計量は dok6。`係度` は dou6 |
| 嚟 | **lai4** | lai4 | lai2 は変調 |

## やってはいけないこと

- 3漢字有を編集する
- 29028 H:J を LSHK の正にする
- Yale / 千島 / 別方言を粤拼として入れる
- 1992 建議や単語帳 JSON で先頭を一括置換する
- `近` `行` の先頭を多数決する
- `愛 ngoi3` を `oi3` に落とす
- gold に `<phoneme>` を付ける
- 出版辞書本文を商用アプリに取り込む
