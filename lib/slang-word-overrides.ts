export type WordOverride = { jyutping: string; kana: string };

// 単語帳に無い語と、辞書のカタカナ表記を単語のときだけ変えたい語を書く。
// 読みの選択（どの粤ピンを使うか）は public/slang-word-readings.json が単語帳から作る。
// ここにある単語は、同じ長さなら単語帳より優先する。キーの文字数と配列の長さを同じにする。
// 同じ漢字でも文で読みが変わる語（最近 gan6 / kan5）は slang-context-readings.ts。
export const slangWordOverrides: Record<string, WordOverride[]> = {
  廁所: [
    { jyutping: 'ci3', kana: 'チー' },
    { jyutping: 'so2', kana: 'ソー' },
  ],
  係度: [
    { jyutping: 'hai6', kana: 'ハイ' },
    { jyutping: 'dou6', kana: 'ドウ' },
  ],
  // 辞書の先頭は 安 no1（ノー）。挨拶の午安は on1。
  午安: [
    { jyutping: 'ng5', kana: 'ン(グ)' },
    { jyutping: 'on1', kana: 'オン' },
  ],
  唔該: [
    { jyutping: 'm4', kana: 'ンー' },
    { jyutping: 'goi1', kana: 'ゴォーイ' },
  ],
  // あれをください。要は欲しいの3声。辞書先頭の yiu1 は使わない。
  我要嗰個: [
    { jyutping: 'ngo5', kana: 'ンォー' },
    { jyutping: 'jiu3', kana: 'イーウ' },
    { jyutping: 'go2', kana: 'ゴー' },
    { jyutping: 'go3', kana: 'ゴー' },
  ],
  我要呢個: [
    { jyutping: 'ngo5', kana: 'ンォー' },
    { jyutping: 'jiu3', kana: 'イーウ' },
    { jyutping: 'ni1', kana: 'ニー' },
    { jyutping: 'go3', kana: 'ゴー' },
  ],
  茄汁: [
    { jyutping: 'ke4', kana: 'ケー' },
    { jyutping: 'zap1', kana: 'ジャプ' },
  ],
  蕃茄: [
    { jyutping: 'faan1', kana: 'ファーン(ヌ)' },
    { jyutping: 'ke4', kana: 'ケー' },
  ],
  茄子: [
    { jyutping: 'ke4', kana: 'ケー' },
    { jyutping: 'zi2', kana: 'ジィー' },
  ],
  薑: [
    { jyutping: 'geon1', kana: 'ギェオーン' },
  ],
  撈丁: [
    { jyutping: 'lou1', kana: 'ロウ' },
    { jyutping: 'ding1', kana: 'デン(グ)' },
  ],
  西多士: [
    { jyutping: 'sai1', kana: 'サイ' },
    { jyutping: 'do1', kana: 'ドー' },
    { jyutping: 'si2', kana: 'シィー' },
  ],
  三文治: [
    { jyutping: 'saam1', kana: 'サーム' },
    { jyutping: 'man4', kana: 'マン(ヌ)' },
    { jyutping: 'zi6', kana: 'ジィー' },
  ],
  咖哩: [
    { jyutping: 'gaa3', kana: 'ガー' },
    { jyutping: 'lei1', kana: 'レイ' },
  ],
  㧬: [
    { jyutping: 'ngung2', kana: 'ンォーン' },
  ],
  // 単字のカード。長い罵倒句の笨柒は単語帳で cat1 のまま。
  柒: [
    { jyutping: 'cat6', kana: 'チャッ(トゥ)' },
  ],
};
