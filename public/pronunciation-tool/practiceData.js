/* 練習用単語データ */

const SI_TONE_WORDS = [
  { chinese: "詩", jyutping: "si1" },
  { chinese: "史", jyutping: "si2" },
  { chinese: "試", jyutping: "si3" },
  { chinese: "時", jyutping: "si4" },
  { chinese: "市", jyutping: "si5" },
  { chinese: "事", jyutping: "si6" }
];

const practiceGroups = [
  {
    id: "practice1",
    name: "練習①",
    words: [
      { chinese: "詩", jyutping: "si1" },
      { chinese: "史", jyutping: "si2" },
      { chinese: "試", jyutping: "si3" },
      { chinese: "時", jyutping: "si4" },
      { chinese: "市", jyutping: "si5" },
      { chinese: "事", jyutping: "si6" },
      { chinese: "濕", jyutping: "sap1" },
      { chinese: "失", jyutping: "sat1" },
      { chinese: "噻", jyutping: "sak1" }
    ]
  },
  {
    id: "practice2",
    name: "練習②",
    words: [
      { chinese: "夫", jyutping: "fu1" },
      { chinese: "苦", jyutping: "fu2" },
      { chinese: "富", jyutping: "fu3" },
      { chinese: "乎", jyutping: "fu4" },
      { chinese: "婦", jyutping: "fu5" },
      { chinese: "父", jyutping: "fu6" },
      { chinese: "濕", jyutping: "sap1" },
      { chinese: "筆", jyutping: "bat1" },
      { chinese: "黑", jyutping: "hak1" }
    ]
  },
  {
    id: "practice3",
    name: "練習③",
    words: [
      { chinese: "3", jyutping: "saam1" },
      { chinese: "9", jyutping: "gau2" },
      { chinese: "4", jyutping: "sei3" },
      { chinese: "同", jyutping: "tung4" },
      { chinese: "5", jyutping: "ng5" },
      { chinese: "2", jyutping: "ji6" },
      { chinese: "10", jyutping: "sap6" },
      { chinese: "7", jyutping: "cat1" },
      { chinese: "6", jyutping: "luk6" }
    ]
  },
  {
    id: "practice4",
    name: "練習④",
    words: [
      { chinese: "7", jyutping: "cat1" },
      { chinese: "9", jyutping: "gau2" },
      { chinese: "8", jyutping: "baat3" },
      { chinese: "同", jyutping: "tung4" },
      { chinese: "5", jyutping: "ng5" },
      { chinese: "6", jyutping: "luk6" },
      { chinese: "10", jyutping: "sap6" },
      { chinese: "7", jyutping: "cat1" },
      { chinese: "6", jyutping: "luk6" }
    ]
  },
  {
    id: "practice5",
    name: "練習⑤",
    words: [
      { chinese: "香", jyutping: "hoeng1" },
      { chinese: "港", jyutping: "gong2" },
      { chinese: "腳", jyutping: "goek3" },
      { chinese: "唔", jyutping: "m4" },
      { chinese: "美", jyutping: "mei5" },
      { chinese: "麗", jyutping: "lai6" },
      { chinese: "急", jyutping: "gap1" },
      { chinese: "襪", jyutping: "mat6" },
      { chinese: "着", jyutping: "zoek3" }
    ]
  },
  {
    id: "practice6",
    name: "練習⑥",
    words: [
      { chinese: "風", jyutping: "fung1" },
      { chinese: "水", jyutping: "seoi2" },
      { chinese: "到", jyutping: "dou3" },
      { chinese: "時", jyutping: "si4" },
      { chinese: "我", jyutping: "ngo5" },
      { chinese: "順", jyutping: "seon6" },
      { chinese: "劫", jyutping: "gip3" },
      { chinese: "發", jyutping: "faat3" },
      { chinese: "赤", jyutping: "cek3" }
    ]
  },
  {
    id: "practice7",
    name: "練習⑦",
    words: [
      { chinese: "豬", jyutping: "zyu1" },
      { chinese: "狗", jyutping: "gau2" },
      { chinese: "兔", jyutping: "tou3" },
      { chinese: "牛", jyutping: "ngau4" },
      { chinese: "馬", jyutping: "maa5" },
      { chinese: "象", jyutping: "zoeng6" },
      { chinese: "畜", jyutping: "cuk1" },
      { chinese: "雀", jyutping: "zoek3" },
      { chinese: "鶴", jyutping: "hok6" }
    ]
  },
  {
    id: "practice8",
    name: "練習⑧",
    words: [
      { chinese: "輕", jyutping: "hing1" },
      { chinese: "走", jyutping: "zau2" },
      { chinese: "過", jyutping: "gwo3" },
      { chinese: "田", jyutping: "tin4" },
      { chinese: "野", jyutping: "je5" },
      { chinese: "路", jyutping: "lou6" },
      { chinese: "不", jyutping: "bat1" },
      { chinese: "吃", jyutping: "hek3" },
      { chinese: "力", jyutping: "lik6" }
    ]
  },
  {
    id: "practice9",
    name: "練習⑨",
    words: [
      { chinese: "張", jyutping: "zoeng1" },
      { chinese: "仔", jyutping: "zai2" },
      { chinese: "要", jyutping: "jiu3" },
      { chinese: "同", jyutping: "tung4" },
      { chinese: "我", jyutping: "ngo5" },
      { chinese: "哋", jyutping: "dei6", tts: "地" },
      { chinese: "織", jyutping: "zik1" },
      { chinese: "只", jyutping: "zek3", tts: "隻" },
      { chinese: "襪", jyutping: "mat6" }
    ]
  },
  {
    id: "practice10",
    name: "練習⑩",
    words: [
      { chinese: "香", jyutping: "hoeng1" },
      { chinese: "港", jyutping: "gong2" },
      { chinese: "要", jyutping: "jiu3" },
      { chinese: "人", jyutping: "jan4" },
      { chinese: "快", jyutping: "faai3" },
      { chinese: "樂", jyutping: "lok6" },
      { chinese: "不", jyutping: "bat1" },
      { chinese: "缺", jyutping: "kyut3" },
      { chinese: "食", jyutping: "sik6" }
    ]
  },
  {
    id: "two1",
    name: "1声+1〜6",
    row: 2,
    words: [
      { chinese: "開心", jyutping: "hoi1 sam1" },
      { chinese: "香港", jyutping: "hoeng1 gong2" },
      { chinese: "新界", jyutping: "san1 gaai3" },
      { chinese: "新年", jyutping: "san1 nin4" },
      { chinese: "鮮奶", jyutping: "sin1 naai5" },
      { chinese: "多謝", jyutping: "do1 ze6" }
    ]
  },
  {
    id: "two2",
    name: "2声+1〜6",
    row: 2,
    words: [
      { chinese: "手機", jyutping: "sau2 gei1" },
      { chinese: "海水", jyutping: "hoi2 seoi2" },
      { chinese: "好貴", jyutping: "hou2 gwai3" },
      { chinese: "早晨", jyutping: "zou2 san4" },
      { chinese: "海馬", jyutping: "hoi2 maa5" },
      { chinese: "好味", jyutping: "hou2 mei6" }
    ]
  },
  {
    id: "two3",
    name: "3声+1〜6",
    row: 2,
    words: [
      { chinese: "放鬆", jyutping: "fong3 sung1" },
      { chinese: "四點", jyutping: "sei3 dim2" },
      { chinese: "再見", jyutping: "zoi3 gin3" },
      { chinese: "太陽", jyutping: "taai3 joeng4" },
      { chinese: "跳舞", jyutping: "tiu3 mou5" },
      { chinese: "介紹", jyutping: "gaai3 siu6" }
    ]
  },
  {
    id: "two4",
    name: "4声+1〜6",
    row: 2,
    words: [
      { chinese: "唔該", jyutping: "m4 goi1" },
      { chinese: "唔好", jyutping: "m4 hou2" },
      { chinese: "遊戲", jyutping: "jau4 hei3" },
      { chinese: "茶樓", jyutping: "caa4 lau4" },
      { chinese: "朋友", jyutping: "pang4 jau5" },
      { chinese: "唔係", jyutping: "m4 hai6" }
    ]
  },
  {
    id: "two5",
    name: "5声+1〜6",
    row: 2,
    words: [
      { chinese: "耳機", jyutping: "ji5 gei1" },
      { chinese: "你好", jyutping: "nei5 hou2" },
      { chinese: "買菜", jyutping: "maai5 coi3" },
      { chinese: "奶茶", jyutping: "naai5 caa4" },
      { chinese: "美女", jyutping: "mei5 neoi5" },
      { chinese: "我哋", jyutping: "ngo5 dei6" }
    ]
  },
  {
    id: "two6",
    name: "6声+1〜6",
    row: 2,
    words: [
      { chinese: "大家", jyutping: "daai6 gaa1" },
      { chinese: "電影", jyutping: "din6 jing2" },
      { chinese: "大意", jyutping: "daai6 ji3" },
      { chinese: "大人", jyutping: "daai6 jan4" },
      { chinese: "外語", jyutping: "ngoi6 jyu5" },
      { chinese: "問候", jyutping: "man6 hau6" }
    ]
  }
];

const MA_TONE_WORDS = [
  { chinese: "妈", pinyin: "mā", pinyinPh: "ma1", jyutping: "ma1", tone: 1 },
  { chinese: "麻", pinyin: "má", pinyinPh: "ma2", jyutping: "ma2", tone: 2 },
  { chinese: "马", pinyin: "mǎ", pinyinPh: "ma3", jyutping: "ma3", tone: 3 },
  { chinese: "骂", pinyin: "mà", pinyinPh: "ma4", jyutping: "ma4", tone: 4 },
  { chinese: "吗", pinyin: "ma", pinyinPh: "ma5", toneKey: "ma0", tone: 0 }
];

const mandarinPracticeGroups = [
  {
    id: "mandarin1",
    name: "妈麻马骂吗",
    words: [
      { chinese: "妈", pinyin: "mā", pinyinPh: "ma1", jyutping: "ma1", tone: 1 },
      { chinese: "麻", pinyin: "má", pinyinPh: "ma2", jyutping: "ma2", tone: 2 },
      { chinese: "马", pinyin: "mǎ", pinyinPh: "ma3", jyutping: "ma3", tone: 3 },
      { chinese: "骂", pinyin: "mà", pinyinPh: "ma4", jyutping: "ma4", tone: 4 },
      { chinese: "吗", pinyin: "ma", pinyinPh: "ma5", toneKey: "ma0", tone: 0 }
    ]
  },
  {
    id: "mandarin2",
    name: "八拔把爸吧",
    words: [
      { chinese: "八", pinyin: "bā", pinyinPh: "ba1", tone: 1 },
      { chinese: "拔", pinyin: "bá", pinyinPh: "ba2", tone: 2 },
      { chinese: "把", pinyin: "bǎ", pinyinPh: "ba3", tone: 3 },
      { chinese: "爸", pinyin: "bà", pinyinPh: "ba4", tone: 4 },
      { chinese: "吧", pinyin: "ba", pinyinPh: "ba5", toneKey: "ma0", tone: 0 }
    ]
  },
  {
    id: "mandarin3",
    name: "搭达打大哒",
    words: [
      { chinese: "搭", pinyin: "dā", pinyinPh: "da1", tone: 1 },
      { chinese: "达", pinyin: "dá", pinyinPh: "da2", tone: 2 },
      { chinese: "打", pinyin: "dǎ", pinyinPh: "da3", tone: 3 },
      { chinese: "大", pinyin: "dà", pinyinPh: "da4", tone: 4 },
      { chinese: "哒", pinyin: "da", pinyinPh: "da5", toneKey: "ma0", tone: 0 }
    ]
  },
  {
    id: "mandarin4",
    name: "一姨椅意",
    words: [
      { chinese: "一", pinyin: "yī", pinyinPh: "yi1", tone: 1 },
      { chinese: "姨", pinyin: "yí", pinyinPh: "yi2", tone: 2 },
      { chinese: "椅", pinyin: "yǐ", pinyinPh: "yi3", tone: 3 },
      { chinese: "意", pinyin: "yì", pinyinPh: "yi4", tone: 4 }
    ]
  },
  {
    id: "mandarin5",
    name: "屋无五雾",
    words: [
      { chinese: "屋", pinyin: "wū", pinyinPh: "wu1", tone: 1 },
      { chinese: "无", pinyin: "wú", pinyinPh: "wu2", tone: 2 },
      { chinese: "五", pinyin: "wǔ", pinyinPh: "wu3", tone: 3 },
      { chinese: "雾", pinyin: "wù", pinyinPh: "wu4", tone: 4 }
    ]
  },
  {
    id: "mandarin6",
    name: "诗十史是",
    words: [
      { chinese: "诗", pinyin: "shī", pinyinPh: "shi1", tone: 1 },
      { chinese: "十", pinyin: "shí", pinyinPh: "shi2", tone: 2 },
      { chinese: "史", pinyin: "shǐ", pinyinPh: "shi3", tone: 3 },
      { chinese: "是", pinyin: "shì", pinyinPh: "shi4", tone: 4 }
    ]
  },
  {
    id: "mandarinTwo1",
    name: "1声+1〜4",
    row: 2,
    words: [
      { chinese: "今天", pinyin: "jīn tiān", pinyinPh: "jin1 tian1" },
      { chinese: "中国", pinyin: "zhōng guó", pinyinPh: "zhong1 guo2" },
      { chinese: "黑板", pinyin: "hēi bǎn", pinyinPh: "hei1 ban3" },
      { chinese: "高兴", pinyin: "gāo xìng", pinyinPh: "gao1 xing4" },
      { chinese: "桌子", pinyin: "zhuō zi", pinyinPh: "zhuo1 zi5" }
    ]
  },
  {
    id: "mandarinTwo2",
    name: "2声+1〜4",
    row: 2,
    words: [
      { chinese: "明天", pinyin: "míng tiān", pinyinPh: "ming2 tian1" },
      { chinese: "学习", pinyin: "xué xí", pinyinPh: "xue2 xi2" },
      { chinese: "牛奶", pinyin: "niú nǎi", pinyinPh: "niu2 nai3" },
      { chinese: "学校", pinyin: "xué xiào", pinyinPh: "xue2 xiao4" },
      { chinese: "时候", pinyin: "shí hou", pinyinPh: "shi2 hou5" }
    ]
  },
  {
    id: "mandarinTwo3",
    name: "3声+1〜4",
    row: 2,
    words: [
      { chinese: "老师", pinyin: "lǎo shī", pinyinPh: "lao3 shi1" },
      { chinese: "旅游", pinyin: "lǚ yóu", pinyinPh: "lv3 you2" },
      { chinese: "你好", pinyin: "nǐ hǎo", pinyinPh: "ni3 hao3", tones: [2, 3], toneLabel: "3声+3声→2+3" },
      { chinese: "礼貌", pinyin: "lǐ mào", pinyinPh: "li3 mao4" },
      { chinese: "喜欢", pinyin: "xǐ huan", pinyinPh: "xi3 huan5" }
    ]
  },
  {
    id: "mandarinTwo4",
    name: "4声+1〜4",
    row: 2,
    words: [
      { chinese: "面包", pinyin: "miàn bāo", pinyinPh: "mian4 bao1" },
      { chinese: "问题", pinyin: "wèn tí", pinyinPh: "wen4 ti2" },
      { chinese: "电影", pinyin: "diàn yǐng", pinyinPh: "dian4 ying3" },
      { chinese: "再见", pinyin: "zài jiàn", pinyinPh: "zai4 jian4" },
      { chinese: "谢谢", pinyin: "xiè xie", pinyinPh: "xie4 xie5" }
    ]
  }
];

