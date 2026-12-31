/* ゲーム用の単語データ
 * 
 * 【単語の追加・変更方法】
 * 1. gameWords.json ファイルを編集してください
 * 2. 各単語オブジェクトの形式：
 *    {
 *      "text": "漢字",                    // 表示する漢字
 *      "pronunciation": "発音記号",        // 粵拼（広東語）またはピン音（中国語）
 *      "meaning": "日本語の意味",          // 参考用
 *      "shape": "circle|square|triangle", // 壁の穴の形状
 *      "alternatives": ["代替表記"]        // 音声認識用の代替漢字（オプション）
 *    }
 * 3. shape は "circle", "square", "triangle" から選択
 * 4. alternatives は同音異字や簡体字/繁体字の違いを含める
 * 
 * JSONファイルを編集後、ブラウザをリフレッシュ（Shift + ⌘ + R）すれば反映されます
 */

// JSONファイルから単語データを読み込む
let gameWords = {};
let gameWordsLoaded = false;
let gameWordsLoadPromise = null;

async function loadGameWords() {
  if (gameWordsLoadPromise) {
    return gameWordsLoadPromise;
  }
  
  gameWordsLoadPromise = (async () => {
    try {
      const response = await fetch('gameWords.json');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      gameWords = await response.json();
      gameWordsLoaded = true;
      console.log('✅ 単語リストを読み込みました:', gameWords);
      
      // 統計情報を表示
      const cantoneseCount = {
        level1: gameWords.cantonese?.level1?.length || 0,
        level2: gameWords.cantonese?.level2?.length || 0,
        level3: gameWords.cantonese?.level3?.length || 0
      };
      const mandarinCount = {
        level1: gameWords.mandarin?.level1?.length || 0,
        level2: gameWords.mandarin?.level2?.length || 0,
        level3: gameWords.mandarin?.level3?.length || 0
      };
      console.log('📊 単語数統計:');
      console.log('  広東語:', cantoneseCount);
      console.log('  北京語:', mandarinCount);
    } catch (error) {
      console.error('❌ 単語リストの読み込みエラー:', error);
      // フォールバック: 空のデータ構造
      gameWords = {
        cantonese: { level1: [], level2: [], level3: [] },
        mandarin: { level1: [], level2: [], level3: [] }
      };
      gameWordsLoaded = true;
    }
  })();
  
  return gameWordsLoadPromise;
}

// ページ読み込み時に単語リストを読み込む
loadGameWords();

// 後方互換性のため、旧形式もサポート
const gameWords_legacy = {
  cantonese: {
    level1: [
      // 1文字（categories.jsonから）
      { text: "詩", pronunciation: "si1", meaning: "", shape: "circle", alternatives: ["詩"] },
      { text: "史", pronunciation: "si2", meaning: "", shape: "square", alternatives: ["史"] },
      { text: "試", pronunciation: "si3", meaning: "", shape: "triangle", alternatives: ["試"] },
      { text: "時", pronunciation: "si4", meaning: "", shape: "circle", alternatives: ["時"] },
      { text: "市", pronunciation: "si5", meaning: "", shape: "square", alternatives: ["市"] },
      { text: "事", pronunciation: "si6", meaning: "", shape: "triangle", alternatives: ["事"] },
      { text: "濕", pronunciation: "sap1", meaning: "", shape: "circle", alternatives: ["濕"] },
      { text: "失", pronunciation: "sat1", meaning: "", shape: "square", alternatives: ["失"] },
      { text: "噻", pronunciation: "sek3", meaning: "", shape: "triangle", alternatives: ["噻"] },
      { text: "夫", pronunciation: "fu1", meaning: "", shape: "circle", alternatives: ["夫"] },
      { text: "苦", pronunciation: "fu2", meaning: "", shape: "square", alternatives: ["苦"] },
      { text: "富", pronunciation: "fu3", meaning: "", shape: "triangle", alternatives: ["富"] },
      { text: "乎", pronunciation: "fu4", meaning: "", shape: "circle", alternatives: ["乎"] },
      { text: "婦", pronunciation: "fu5", meaning: "", shape: "square", alternatives: ["婦"] },
      { text: "父", pronunciation: "fu6", meaning: "", shape: "triangle", alternatives: ["父"] },
      { text: "同", pronunciation: "tung4", meaning: "", shape: "circle", alternatives: ["同"] },
      { text: "同", pronunciation: "tung4", meaning: "", shape: "square", alternatives: ["同"] },
      { text: "香", pronunciation: "hoeng1", meaning: "", shape: "triangle", alternatives: ["香"] },
      { text: "港", pronunciation: "gong2", meaning: "", shape: "circle", alternatives: ["港"] },
      { text: "腳", pronunciation: "goek3", meaning: "", shape: "square", alternatives: ["腳"] },
      { text: "唔", pronunciation: "m4", meaning: "", shape: "triangle", alternatives: ["唔"] },
      { text: "美", pronunciation: "mei5", meaning: "", shape: "circle", alternatives: ["美"] },
      { text: "麗", pronunciation: "lai6", meaning: "", shape: "square", alternatives: ["麗"] },
      { text: "急", pronunciation: "gap1", meaning: "", shape: "triangle", alternatives: ["急"] },
      { text: "襪", pronunciation: "mat6", meaning: "", shape: "circle", alternatives: ["襪"] },
      { text: "着", pronunciation: "zoek3", meaning: "", shape: "square", alternatives: ["着"] },
      { text: "風", pronunciation: "fung1", meaning: "", shape: "triangle", alternatives: ["風"] },
      { text: "水", pronunciation: "seoi2", meaning: "", shape: "circle", alternatives: ["水"] },
      { text: "到", pronunciation: "dou3", meaning: "", shape: "square", alternatives: ["到", "倒"] },
      { text: "時", pronunciation: "si4", meaning: "", shape: "triangle", alternatives: ["時"] },
      { text: "我", pronunciation: "ngo5", meaning: "", shape: "circle", alternatives: ["我"] },
      { text: "順", pronunciation: "seon6", meaning: "", shape: "square", alternatives: ["順"] },
      { text: "劫", pronunciation: "gip3", meaning: "", shape: "triangle", alternatives: ["劫"] },
      { text: "發", pronunciation: "faat3", meaning: "", shape: "circle", alternatives: ["發"] },
      { text: "赤", pronunciation: "cek3", meaning: "", shape: "square", alternatives: ["赤"] }
    ],
    level2: [
      // 2文字
      { text: "你好", pronunciation: "nei5 hou2", meaning: "こんにちは", shape: "circle", alternatives: ["你好", "妳好"] },
      { text: "多謝", pronunciation: "do1 ze6", meaning: "ありがとう", shape: "square", alternatives: ["多謝", "多谢"] },
      { text: "再見", pronunciation: "zoi3 gin3", meaning: "さようなら", shape: "triangle", alternatives: ["再見", "再见", "再建"] },
      { text: "早晨", pronunciation: "zou2 san4", meaning: "おはよう", shape: "circle" },
      { text: "唔該", pronunciation: "m4 goi1", meaning: "すみません", shape: "square" },
      { text: "對唔住", pronunciation: "deoi3 m4 zyu6", meaning: "ごめんなさい", shape: "triangle" },
      { text: "幾多", pronunciation: "gei2 do1", meaning: "いくつ", shape: "circle" },
      { text: "幾錢", pronunciation: "gei2 cin2", meaning: "いくら", shape: "square" },
      { text: "乜嘢", pronunciation: "mat1 je5", meaning: "何", shape: "triangle" },
      { text: "點解", pronunciation: "dim2 gaai2", meaning: "なぜ", shape: "circle" }
    ],
    level3: [
      { text: "早晨", pronunciation: "zou2 san4", meaning: "おはよう", shape: "circle", alternatives: ["早晨"] },
      { text: "午安", pronunciation: "ng5 on1", meaning: "こんにちは", shape: "square", alternatives: ["午安"] },
      { text: "晚安", pronunciation: "maan5 on1", meaning: "こんばんは", shape: "triangle", alternatives: ["晚安"] },
      { text: "早抖", pronunciation: "zou2 tau2", meaning: "おやすみなさい", shape: "circle", alternatives: ["早抖"] },
      { text: "多謝", pronunciation: "do1 ze6", meaning: "ありがとう", shape: "square", alternatives: ["多謝"] },
      { text: "對唔住", pronunciation: "deoi3 m4 zyu6", meaning: "ごめんなさい", shape: "triangle", alternatives: ["對唔住"] },
      { text: "冇問題", pronunciation: "mou5 man6 tai4", meaning: "大丈夫です", shape: "circle", alternatives: ["冇問題"] },
      { text: "唔該", pronunciation: "m4 goi1", meaning: "お願いします", shape: "square", alternatives: ["唔該"] },
      { text: "係", pronunciation: "hai6", meaning: "はい", shape: "triangle", alternatives: ["係"] },
      { text: "唔係", pronunciation: "m4 hai6", meaning: "いいえ", shape: "circle", alternatives: ["唔係"] },
      { text: "明白喇", pronunciation: "ming4 baak6 laa3", meaning: "わかりました", shape: "square", alternatives: ["明白喇"] },
      { text: "唔明白", pronunciation: "m4 ming4 baak6", meaning: "わかりません", shape: "triangle", alternatives: ["唔明白"] },
      { text: "拜拜", pronunciation: "baai1 baai3", meaning: "さようなら", shape: "circle", alternatives: ["拜拜"] },
      { text: "我叫〜", pronunciation: "ngo5 giu3 ~", meaning: "私の名前は〜です", shape: "square", alternatives: ["我叫〜"] },
      { text: "幾多錢？", pronunciation: "gei2 do1 cin2", meaning: "いくらですか？", shape: "triangle", alternatives: ["幾多錢？"] },
      { text: "喺邊度？", pronunciation: "hai2 bin1 dou6", meaning: "どこですか？", shape: "circle", alternatives: ["喺邊度？"] },
      { text: "幾時？", pronunciation: "gei2 si4", meaning: "いつですか？", shape: "square", alternatives: ["幾時？"] },
      { text: "點解？", pronunciation: "dim2 gaai2", meaning: "なぜですか？", shape: "triangle", alternatives: ["點解？"] },
      { text: "點做？", pronunciation: "dim2 zou6", meaning: "どうやって？", shape: "circle", alternatives: ["點做？"] },
      { text: "邊個？", pronunciation: "bin1 go3", meaning: "誰ですか？", shape: "square", alternatives: ["邊個？"] },
      { text: "邊個？", pronunciation: "bin1 go3", meaning: "どれですか？", shape: "triangle", alternatives: ["邊個？"] },
      { text: "有冇〜？", pronunciation: "jau5 mou5 ~", meaning: "〜はありますか？", shape: "circle", alternatives: ["有冇〜？"] },
      { text: "請寫低", pronunciation: "cing2 se2 dai1", meaning: "書いてください", shape: "square", alternatives: ["請寫低"] },
      { text: "太貴喇", pronunciation: "taai3 gwai3 laa3", meaning: "高すぎます", shape: "triangle", alternatives: ["太貴喇"] },
      { text: "平啲啦", pronunciation: "peng4 di1 laa1", meaning: "安くしてください", shape: "circle", alternatives: ["平啲啦"] },
      { text: "細咗啲", pronunciation: "sai3 zo2 di1", meaning: "ちょっと小さいです", shape: "square", alternatives: ["細咗啲"] },
      { text: "大咗啲", pronunciation: "daai6 zo2 di1", meaning: "ちょっと大きいです", shape: "triangle", alternatives: ["大咗啲"] },
      { text: "啱啱好", pronunciation: "ngaam1 ngaam1 hou2", meaning: "ちょうどいいです", shape: "circle", alternatives: ["啱啱好"] },
      { text: "冇訂位", pronunciation: "mou5 deng6 wai2", meaning: "予約していません", shape: "square", alternatives: ["冇訂位"] },
      { text: "兩位", pronunciation: "loeng5 wai2", meaning: "2人です", shape: "triangle", alternatives: ["兩位"] },
      { text: "唔該水", pronunciation: "m4 goi1 seoi2", meaning: "お水をください", shape: "circle", alternatives: ["唔該水"] },
      { text: "唔該茶", pronunciation: "m4 goi1 caa4", meaning: "お茶をください", shape: "square", alternatives: ["唔該茶"] },
      { text: "好好味", pronunciation: "hou2 hou2 mei6", meaning: "おいしいです", shape: "triangle", alternatives: ["好好味"] },
      { text: "我飽喇", pronunciation: "ngo5 baau2 laa3", meaning: "お腹いっぱいです", shape: "circle", alternatives: ["我飽喇"] },
      { text: "分開計", pronunciation: "fan1 hoi1 gai3", meaning: "別々に払います", shape: "square", alternatives: ["分開計"] },
      { text: "我想去〜", pronunciation: "ngo5 soeng2 heoi3 ~", meaning: "〜に行きたいです", shape: "triangle", alternatives: ["我想去〜"] },
      { text: "點去？", pronunciation: "dim2 heoi3", meaning: "どうやって行きますか？", shape: "circle", alternatives: ["點去？"] },
      { text: "搭的士", pronunciation: "daap3 dik1 si2", meaning: "タクシーでお願いします", shape: "square", alternatives: ["搭的士"] },
      { text: "搭地鐵", pronunciation: "daap3 dei6 tit3", meaning: "MTRでお願いします", shape: "triangle", alternatives: ["搭地鐵"] },
      { text: "喺度停", pronunciation: "hai2 dou6 ting4", meaning: "ここで止めてください", shape: "circle", alternatives: ["喺度停"] },
      { text: "幾多錢？", pronunciation: "gei2 do1 cin2", meaning: "いくらですか？", shape: "square", alternatives: ["幾多錢？"] },
      { text: "救命呀！", pronunciation: "gau3 meng6 aa3", meaning: "助けて！", shape: "triangle", alternatives: ["救命呀！"] },
      { text: "叫警察", pronunciation: "giu3 ging2 caat3", meaning: "警察を呼んでください", shape: "circle", alternatives: ["叫警察"] },
      { text: "叫白車", pronunciation: "giu3 baak6 ce1", meaning: "救急車を呼んでください", shape: "square", alternatives: ["叫白車"] },
      { text: "我病咗", pronunciation: "ngo5 beng6 zo2", meaning: "病気です", shape: "triangle", alternatives: ["我病咗"] },
      { text: "好痛", pronunciation: "hou2 tung3", meaning: "痛いです", shape: "circle", alternatives: ["好痛"] },
      { text: "好開心", pronunciation: "hou2 hoi1 sam1", meaning: "嬉しいです", shape: "square", alternatives: ["好開心"] },
      { text: "好玩", pronunciation: "hou2 waan2", meaning: "楽しいです", shape: "triangle", alternatives: ["好玩"] },
      { text: "好攰", pronunciation: "hou2 gwi6", meaning: "疲れました", shape: "circle", alternatives: ["好攰"] },
      { text: "好眼瞓", pronunciation: "hou2 ngaan5 fan3", meaning: "眠いです", shape: "square", alternatives: ["好眼瞓"] },
      { text: "好熱", pronunciation: "hou2 jit6", meaning: "暑いです", shape: "triangle", alternatives: ["好熱"] },
      { text: "等陣", pronunciation: "dang2 zan6", meaning: "ちょっと待ってください", shape: "circle", alternatives: ["等陣"] },
      { text: "唔使喇", pronunciation: "m4 sai2 laa3", meaning: "大丈夫です（不要です）", shape: "square", alternatives: ["唔使喇"] },
      { text: "夠喇", pronunciation: "gau3 laa3", meaning: "もういいです", shape: "triangle", alternatives: ["夠喇"] },
      { text: "真係？", pronunciation: "zan1 hai6", meaning: "本当ですか？", shape: "circle", alternatives: ["真係？"] },
      { text: "加油！", pronunciation: "gaa1 jau4", meaning: "頑張って！", shape: "square", alternatives: ["加油！"] }
    ]
  },
  mandarin: {
    level1: [
      // 1文字
    ],
    level2: [
      // 2文字
      { text: "你好", pronunciation: "nǐ hǎo", meaning: "こんにちは", shape: "circle" },
      { text: "謝謝", pronunciation: "xiè xiè", meaning: "ありがとう", shape: "square" },
      { text: "再見", pronunciation: "zài jiàn", meaning: "さようなら", shape: "triangle" },
      { text: "早上", pronunciation: "zǎo shàng", meaning: "おはよう", shape: "circle" },
      { text: "對不起", pronunciation: "duì bù qǐ", meaning: "すみません", shape: "square" },
      { text: "不好意思", pronunciation: "bù hǎo yì si", meaning: "ごめんなさい", shape: "triangle" },
      { text: "多少", pronunciation: "duō shǎo", meaning: "いくつ", shape: "circle" },
      { text: "什麼", pronunciation: "shén me", meaning: "何", shape: "square" },
      { text: "為什麼", pronunciation: "wèi shén me", meaning: "なぜ", shape: "triangle" },
      { text: "怎麼樣", pronunciation: "zěn me yàng", meaning: "どう", shape: "circle" }
    ],
    level3: [
      // 空（広東語のみ使用）
    ]
  }
};

// 形状の定義（壁のくり抜き形）
const shapes = {
  circle: {
    name: "circle",
    draw: (ctx, x, y, size) => {
      ctx.beginPath();
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  square: {
    name: "square",
    draw: (ctx, x, y, size) => {
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  },
  triangle: {
    name: "triangle",
    draw: (ctx, x, y, size) => {
      ctx.beginPath();
      ctx.moveTo(x, y - size / 2);
      ctx.lineTo(x + size / 2, y + size / 2);
      ctx.lineTo(x - size / 2, y + size / 2);
      ctx.closePath();
      ctx.fill();
    }
  }
};
