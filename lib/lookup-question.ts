export type LookupIntent = 'translate' | 'explain' | 'plain';

export type LookupQuestion = {
  intent: LookupIntent;
  target: string;
  /** 広東語として発音する。日本語→広東語には渡さない。 */
  speakText: string | null;
  /** 日本語→広東語に渡す中身。質問の枠は含まない。 */
  translateText: string | null;
};

const ASK = '(?:の|ん|ですか|でしょうか)?';

const TRANSLATE_FRAMES: RegExp[] = [
  new RegExp(`^(.*?)(?:って|は)(?:広東語|カントン語|粵語|粤語)(?:で|では)(?:なんていう|何ていう|何という|何と言う|なんという|なんと言う|何)${ASK}$`),
  new RegExp(`^(.*?)って(?:なんていう|何ていう|何という|何と言う|なんという|なんと言う)${ASK}$`),
];

const EXPLAIN_FRAMES: RegExp[] = [
  /^(.*?)ってどういう意味(?:なの|ですか|でしょう)?$/,
  /^(.*?)ってどんな意味(?:なの|ですか)?$/,
  /^(.*?)ってどういうこと(?:ですか)?$/,
  /^(.*?)の意味を教えて$/,
  /^(.*?)の意味は$/,
];

const KANA = /[\u3040-\u309F\u30A0-\u30FF]/;
const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function askedForm(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[?？!！。．]+$/g, '')
    .trim();
}

function takeFrame(text: string, frames: RegExp[]): string | null {
  for (const frame of frames) {
    const match = text.match(frame);
    const target = match?.[1]?.trim() ?? '';
    if (target) return target;
  }
  return null;
}

function cantoneseNumber(value: number): string {
  if (value === 0) return '零';
  const thousands = Math.floor(value / 1000);
  const hundreds = Math.floor((value % 1000) / 100);
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  let out = '';
  if (thousands) out += DIGITS[thousands] + '千';
  if (hundreds) out += DIGITS[hundreds] + '百';
  else if (thousands && (tens || ones)) out += '零';
  if (tens) {
    if (!(tens === 1 && thousands === 0 && hundreds === 0)) out += DIGITS[tens];
    out += '十';
  } else if ((thousands || hundreds) && ones) out += '零';
  if (ones) out += DIGITS[ones];
  return out;
}

export function expandArabicNumbers(text: string): string {
  return text.replace(/[0-9]+/g, (raw) => {
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0 || value > 9999) return raw;
    return cantoneseNumber(value);
  });
}

export function parseLookupQuestion(input: string): LookupQuestion {
  const original = input.normalize('NFC').trim();
  const asked = askedForm(original);
  const translateTarget = takeFrame(asked, TRANSLATE_FRAMES);
  if (translateTarget) {
    return {
      intent: 'translate',
      target: translateTarget,
      speakText: null,
      translateText: translateTarget,
    };
  }
  const explainTarget = takeFrame(asked, EXPLAIN_FRAMES);
  if (explainTarget) {
    if (KANA.test(explainTarget)) {
      return {
        intent: 'explain',
        target: explainTarget,
        speakText: null,
        translateText: explainTarget,
      };
    }
    const speakText = expandArabicNumbers(explainTarget);
    return {
      intent: 'explain',
      target: explainTarget,
      speakText,
      translateText: null,
    };
  }
  return {
    intent: 'plain',
    target: original,
    speakText: null,
    translateText: null,
  };
}
