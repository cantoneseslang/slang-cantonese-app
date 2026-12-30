import data from "@/data/learn/items.json";

export type BandId = "open" | "street" | "food" | "life" | "grammar";

export type LearnItem = {
  id: string;
  hanzi: string;
  japanese: string;
  genres: string[];
  band: BandId;
};

export type Genre = {
  id: string;
  title: string;
  band: BandId;
};

export const bands: { id: BandId; label: string }[] = data.bands as { id: BandId; label: string }[];

export const genres: Genre[] = data.genres as Genre[];

const hidden = new Set(["黐線"]);
const hanziChar = /[\u4e00-\u9fff]/;

export function plainJapanese(text: string) {
  return text.replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
}

export function sharesItsCharacters(item: LearnItem) {
  const japanese = plainJapanese(item.japanese);
  return [...item.hanzi].some((char) => hanziChar.test(char) && japanese.includes(char));
}

export const items: LearnItem[] = (data.items as LearnItem[]).filter(
  (item) => !hidden.has(item.hanzi) && !item.hanzi.includes("交叉")
);

// 字面を見て日本語が分かる語。共通漢字の有無ではなく、字そのものを見て外した。
const obviousHanzi = new Set([
  "早晨", "午安", "再見", "拜拜", "好高興認識你",
  "當然啦", "呢度落車得唔得？", "唔使找錢", "需要幾多時間？",
  "可唔可以講慢啲", "可唔可以講多次", "可唔可以寫喺度",
  "平啲啦", "好貴啊", "幾多錢",
  "熱嘅", "凍嘅", "走冰", "少甜", "走甜", "走奶",
  "咖啡", "奶茶", "檸檬茶", "珍珠奶茶", "啤酒", "可樂", "雪碧", "橙汁", "熱朱古力",
  "零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "一百", "一千", "一萬",
  "一蚊", "兩蚊", "三蚊", "四蚊", "五蚊", "六蚊", "七蚊", "八蚊", "九蚊", "十蚊",
  "一百蚊", "五百蚊", "一千蚊", "一千一百蚊", "九千八百七十六蚊", "一萬蚊",
  "甜", "辣", "咸", "凍", "腥", "好辣", "好食", "好飲",
  "跑", "打", "推", "踢",
  "乳豬", "燒鵝", "燒鴨", "白切雞", "揚州炒飯", "福建炒飯", "西炒飯", "星洲炒米",
  "雞髀", "炸雞翼", "西吐司", "波蘿包", "蛋撻", "炸薯條", "三明治", "油條", "咖哩",
  "蝦餃", "燒賣", "叉燒包", "蘿蔔糕", "豉汁排骨", "炒飯", "小籠包", "水仙",
  "筷子", "匙羹", "細碟", "細碗", "牙籤", "叉", "刀", "紙巾", "蠔油", "鹽", "胡椒粉", "紅醋", "黑醋",
  "蝦", "蟹", "蛋", "麵", "冬菇", "洋蔥", "蒜", "薑", "蔥", "辣椒", "紅蘿蔔", "薯仔", "蕃茄", "青瓜",
  "茄子", "芽菜", "南瓜", "西芹", "花生", "蘋果", "橙", "香蕉", "西瓜", "桃", "梨",
  "燒", "燉", "熟", "全熟", "半生",
  "中午", "下晝", "遲啲", "下個禮拜", "上個禮拜",
  "星期一", "星期二", "星期三", "星期四", "星期五", "星期六",
  "入面", "出面", "屋企", "辦公室", "餐廳", "超級市場", "車站", "機場", "沙灘", "河", "鄉下", "電單車", "行路",
  "陰", "濕",
  "紅色", "藍色", "黃色", "綠色", "橙色", "粉紅色", "黑色",
  "爸爸", "媽媽", "哥哥", "姐姐", "老公", "老婆", "仔", "女", "爺爺", "嫲嫲", "阿姨", "表哥",
  "老師", "醫生", "工程師", "程序員", "廚師", "律師", "銷售員", "經理", "藝術家", "音樂家", "演員",
  "狗", "貓", "雀仔", "兔仔", "豬", "雞", "鴨", "鵝", "老虎", "獅子", "長頸鹿", "熊", "熊貓",
  "面", "眼", "頭髮", "頸", "手臂", "肚", "腳", "腳板", "腳趾",
  "開心", "傷心", "驚", "嚇一跳", "悶", "放鬆", "自豪", "妒忌", "孤單",
  "細", "矮", "闊", "窄", "輕", "快", "慢", "舊", "好", "差", "容易",
  "我", "你", "我哋", "你哋",
  "幾時", "幾多", "同", "但係", "因為", "所以", "如果", "當", "當...嘅時候", "真係", "成日", "經常", "從來冇",
  "快啲", "慢慢", "小心", "喺...入面", "去", "由", "好多", "一啲", "多啲", "夠",
  "我覺得", "我同意", "我唔同意", "我寧願", "我建議", "我推薦",
  "請", "一定要", "應該", "唔應該",
  "好煩", "恭喜", "救命", "停", "非禮啊", "搶嘢啊", "小心啲", "快啲走",
  "菠菜", "我鍾意", "我唔鍾意", "我諗", "巴士站有落",
]);

const nameList = new Set(["hospitals", "mtr_stations", "kowloon_walled_city_characters"]);

export const quizItems: LearnItem[] = items.filter((item) => {
  if (item.genres.every((genre) => nameList.has(genre))) return false;
  const japanese = plainJapanese(item.japanese);
  if (!japanese) return false;
  if ([...item.hanzi].length > 8) return false;
  if (/[A-Za-z0-9]/.test(item.hanzi)) return false;
  if (obviousHanzi.has(item.hanzi)) return false;
  return !sharesItsCharacters(item);
});

export function bandLabel(id: BandId) {
  return bands.find((band) => band.id === id)?.label ?? id;
}

export function genreById(id: string) {
  return genres.find((genre) => genre.id === id) ?? null;
}

export function itemById(id: string) {
  return items.find((item) => item.id === id) ?? null;
}

export function itemsInGenre(id: string) {
  return items.filter((item) => item.genres.includes(id));
}

export function itemsInBand(id: BandId) {
  return items.filter((item) => item.band === id);
}

export function genreCount(id: string) {
  return itemsInGenre(id).length;
}

const bandOrder: BandId[] = ["open", "street", "food", "life", "grammar"];

export function shiftBand(id: BandId, direction: -1 | 1): BandId {
  const index = Math.min(Math.max(bandOrder.indexOf(id) + direction, 0), bandOrder.length - 1);
  return bandOrder[index];
}
