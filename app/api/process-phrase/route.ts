import { NextRequest, NextResponse } from 'next/server';
import Papa from 'papaparse';
import fs from 'fs';
import path from 'path';
import { pickContextReadings } from '@/lib/slang-context-readings';
import { repairObjectRequest } from '@/lib/repair-give-request';
import { parseLookupQuestion } from '@/lib/lookup-question';
import { insertLookupEvent, listActiveOverrides, overrideForPhrase, readPhraseExample, savePhraseExample } from '@/lib/lookup-store';

// CSVデータとJSONデータを事前に読み込む
const jyutpingDataPath = path.join(process.cwd(), 'public/google_drive_data.csv');
const katakanaDataPath = path.join(process.cwd(), 'public/katakana_conversion_data.csv');

// DeepSeek を優先。残高不足などで失敗したときだけ Google Cloud Translation にフォールバック
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';
const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;
const GOOGLE_TRANSLATE_URL = 'https://translation.googleapis.com/language/translate/v2';

if (!DEEPSEEK_API_KEY) {
  console.error('DeepSeek API key is not configured. Please set DEEPSEEK_API_KEY in environment variables.');
}
if (!GOOGLE_API_KEY) {
  console.error('GOOGLE_API_KEY is not configured. Fallback translation will be unavailable.');
}

let jyutpingDict: Record<string, string[]> = {};
let katakanaDict: Record<string, string> = {};
let dataLoaded = false;

const normalizeText = (text: string): string =>
  text
    .normalize('NFC')
    .replace(/\r\n/g, '\n')
    .trim();

const ORDER_PHRASES: Record<string, string> = {
  走甜: '砂糖抜き',
  走冰: '氷なし',
  少甜: '甘さ控えめ',
  走奶: 'ミルク抜き',
};

function outputCap(text: string): number {
  const chars = Array.from(text.trim()).length;
  return Math.min(200, Math.max(24, chars * 3));
}

function cleanTranslatedText(text: string): string {
  return text
    .replace(/^["'「」『』【】（）()\[\]]+/, '')
    .replace(/["'「」『』【】（）()\[\]]+$/, '')
    .replace(/\n+/g, ' ')
    .trim();
}

async function translateWithGoogle(
  text: string,
  source: string,
  target: string
): Promise<string> {
  if (!GOOGLE_API_KEY) {
    throw new Error('Google API key is not configured');
  }

  const response = await fetch(`${GOOGLE_TRANSLATE_URL}?key=${GOOGLE_API_KEY}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: text,
      source,
      target,
      format: 'text',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Google Translate API error:', response.status, errorText);
    throw new Error(`Google Translate API error: ${response.status}`);
  }

  const jsonResponse = await response.json();
  const translated =
    jsonResponse?.data?.translations?.[0]?.translatedText?.trim() || '';
  return cleanTranslatedText(translated);
}

async function callDeepSeekChat(
  messages: Array<{ role: string; content: string }>,
  options: { max_tokens?: number; temperature?: number; top_p?: number } = {}
): Promise<string> {
  if (!DEEPSEEK_API_KEY) {
    throw new Error('DeepSeek API key is not configured');
  }

  const response = await fetch(DEEPSEEK_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'deepseek-flash',
      thinking: { type: 'disabled' },
      messages,
      max_tokens: options.max_tokens ?? 120,
      temperature: options.temperature ?? 0.3,
      top_p: options.top_p ?? 0.8,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek API error: ${response.status} ${errorText}`);
  }

  const jsonResponse = await response.json();
  const content = jsonResponse.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    throw new Error('DeepSeek API returned empty content');
  }
  return content;
}

function loadData() {
  if (dataLoaded) return;
  
  // 粤ピンデータの読み込み
  const jyutpingContent = fs.readFileSync(jyutpingDataPath, 'utf-8');
  const jyutpingResult = Papa.parse(jyutpingContent, {
    delimiter: '\t',
    header: true,
    skipEmptyLines: true
  });
  
  jyutpingDict = {};
  (jyutpingResult.data as any[]).forEach((row: any) => {
    const char = row.CH;
    const jyutping = row.JP;
    if (char && jyutping) {
      if (!jyutpingDict[char]) {
        jyutpingDict[char] = [];
      }
      jyutpingDict[char].push(jyutping);
    }
  });
  
  // カタカナ変換データの読み込み
  const katakanaContent = fs.readFileSync(katakanaDataPath, 'utf-8');
  katakanaDict = JSON.parse(katakanaContent);
  
  dataLoaded = true;
}

function findAllJyutpingsAndKatakanaForPhrase(phrase: string) {
  loadData();
  
  const resultForPhrase: any[] = [];
  const skipCharacters = new Set([' ', '，', '。', '「', '」', '＜', '＞', '（', '）', '-', '@', '[', ']','|','｜', '?', '!', '/', '、', '？', '！', '：', '；']);
  
  for (let i = 0; i < phrase.length; i++) {
    const char = phrase[i];
    if (skipCharacters.has(char)) {
      resultForPhrase.push([char, [char], [char]]);
    } else {
      const jyutpings = jyutpingDict[char] || ["Not found"];
      const katakanas: string[] = [];
      jyutpings.forEach((jyutping: string) => {
        const jyutpingBase = jyutping.replace(/\d+$/, '');
        const toneMatch = jyutping.match(/\d+$/);
        const katakana = katakanaDict[jyutpingBase] || "Not found";
        if (katakana !== "Not found") {
          katakanas.push(katakana + (toneMatch ? toneMatch[0] : ''));
        } else {
          katakanas.push("Not found");
        }
      });
      resultForPhrase.push([char, jyutpings, katakanas]);
    }
  }
  return resultForPhrase;
}

async function translateJapaneseToCantonese(japaneseText: string): Promise<string> {
  const normalized = normalizeText(japaneseText);

  if (DEEPSEEK_API_KEY) {
    try {
      const raw = await callDeepSeekChat(
        [
          {
            role: 'system',
            content: `あなたはプロの翻訳者です。以下のルールに従って日本語を広東語（繁体字）に翻訳してください：
1. 意味を損なわず自然な口語表現にする
2. 必要に応じて広東語特有の語彙を使用
3. 訳文のみを出力し、説明や注釈は追加しない
4. 物を求める「ください」は「我要」とその物だけにする。「てください」「でください」は動詞の依頼なのでこの形にしない。「唔該」は付けない。「畀」にしない。「我會攞」にしない。物の後ろに「唔該」を置かない
5. 「〜ってなんていう？」「〜って広東語でなんていう？」「〜ってどういう意味？」のような質問では、質問の枠は訳さない。聞きたい語だけを訳す。「なんていう」「どういう意味」「広東語で」は訳文に入れない`,
          },
          {
            role: 'user',
            content: `以下の日本語テキストを自然な広東語に翻訳してください：\n\n${normalized}`,
          },
        ],
        { max_tokens: outputCap(normalized), temperature: 0.3, top_p: 0.8 }
      );
      const translatedText = repairObjectRequest(normalized, cleanTranslatedText(raw));
      console.log('🔧 日本語→広東語 (DeepSeek):', {
        originalLength: normalized.length,
        first50Chars: normalized.substring(0, 50),
        cleanedResponse: translatedText.substring(0, 50),
      });
      if (translatedText) return translatedText;
    } catch (error) {
      console.warn('日本語→広東語 DeepSeek失敗。Google翻訳へフォールバック:', error);
    }
  }

  try {
    const translatedText = repairObjectRequest(
      normalized,
      await translateWithGoogle(normalized, 'ja', 'yue')
    );
    console.log('🔧 日本語→広東語 (Google Translate):', {
      originalLength: normalized.length,
      first50Chars: normalized.substring(0, 50),
      cleanedResponse: translatedText.substring(0, 50),
    });
    if (!translatedText) {
      throw new Error('Empty Google Translate result');
    }
    return translatedText;
  } catch (error) {
    console.error('日本語→広東語 translation error:', error);
    throw new Error('翻訳に失敗しました');
  }
}

function isJapaneseText(text: string): boolean {
  if (!text || text.trim() === '') {
    return false;
  }

  // 日本語文字（ひらがな、カタカナ）が含まれているかチェック
  // 広東語の繁体字と日本語の漢字は重複するため、仮名の存在を日本語判定の主条件とする
  const hiraganaKatakanaRegex = /[\u3040-\u309F\u30A0-\u30FF]/;
  if (hiraganaKatakanaRegex.test(text)) {
    return true;
  }

  return false;
}

async function translateCantoneseToJapanese(cantoneseText: string): Promise<string> {
  const normalized = normalizeText(cantoneseText);
  const ordered = ORDER_PHRASES[normalized.replace(/\s/g, '')];
  if (ordered) return ordered;

  if (DEEPSEEK_API_KEY) {
    try {
      const raw = await callDeepSeekChat(
        [
          {
            role: 'system',
            content: `あなたはプロの翻訳者です。以下のルールに従って広東語を日本語に翻訳してください：
1. 広東語の口語表現を適切な日本語の口語に変換
2. 文化や習慣の違いを考慮して自然な日本語に
3. 敬語は必要に応じて使用
4. 翻訳結果のみを出力し、説明は追加しない
5. 注文の「走」は「抜き」。走甜は砂糖抜き。甘くする、甘さを足す、ではない`,
          },
          {
            role: 'user',
            content: `以下の広東語テキストを自然な日本語に翻訳してください：\n\n${normalized}`,
          },
        ],
        { max_tokens: outputCap(normalized), temperature: 0.3, top_p: 0.8 }
      );
      const translatedText = cleanTranslatedText(raw);
      console.log('🔧 広東語→日本語 (DeepSeek):', {
        originalLength: normalized.length,
        first50Chars: normalized.substring(0, 50),
        cleanedResponse: translatedText.substring(0, 50),
      });
      if (translatedText) return translatedText;
    } catch (error) {
      console.warn('広東語→日本語 DeepSeek失敗。Google翻訳へフォールバック:', error);
    }
  }

  try {
    const translatedText = await translateWithGoogle(normalized, 'yue', 'ja');
    console.log('🔧 広東語→日本語 (Google Translate):', {
      originalLength: normalized.length,
      first50Chars: normalized.substring(0, 50),
      cleanedResponse: translatedText.substring(0, 50),
    });
    if (!translatedText) {
      throw new Error('Empty Google Translate result');
    }
    return translatedText;
  } catch (error) {
    console.error('広東語→日本語 translation error:', error);
    throw new Error('翻訳に失敗しました');
  }
}

function plainChars(text: string): string {
  return text.replace(/[。！？!?，,、\s「」『』""''()（）]/g, '');
}

function splitExampleReply(full: string): { cantonese: string; japanese: string } {
  const parenMatch = full.match(/^(.+?)\s*[（(]\s*(.+?)\s*[）)]\s*$/);
  if (parenMatch && /[\u3040-\u309F\u30A0-\u30FF]/.test(parenMatch[2])) {
    return { cantonese: parenMatch[1].trim(), japanese: parenMatch[2].trim() };
  }
  const kanaAt = full.search(/[\u3040-\u309F\u30A0-\u30FF]/);
  if (kanaAt > 0) {
    return { cantonese: full.slice(0, kanaAt).trim(), japanese: full.slice(kanaAt).trim() };
  }
  return { cantonese: full.trim(), japanese: '' };
}

async function askForExample(phrase: string, again: boolean): Promise<string> {
  return callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '広東語の例文を1つだけ返す。語句そのものではなく、その語句を含む口語の文にする。説明は付けない。形式は「広東語の文（日本語訳）」。',
      },
      {
        role: 'user',
        content: again
          ? `「${phrase}」だけを返すのは不可。この語句を使って、状況が一つ増える文を1つ。`
          : `語句「${phrase}」を使った例文を1つ。`,
      },
    ],
    { max_tokens: 64, temperature: 0.7 }
  );
}

async function generateExampleSentence(word: string, originalJapanese?: string | null): Promise<{ cantonese: string; japanese: string; full: string }> {
  if (!word || word.trim() === '') {
    return {
      cantonese: '例文生成エラー',
      japanese: '単語が無効です',
      full: '例文生成エラー'
    };
  }

  const normalizedWord = normalizeText(word);
  const normalizedOriginal = originalJapanese ? normalizeText(originalJapanese) : '';

  if (normalizedWord.length > 120 || normalizedOriginal.length > 180) {
    return {
      cantonese: '',
      japanese: '',
      full: ''
    };
  }

  const cached = await readPhraseExample(normalizedWord);
  if (cached) {
    console.log('例文キャッシュ再利用', normalizedWord.slice(0, 40));
    return cached;
  }
  
  try {
    if (!DEEPSEEK_API_KEY) {
      throw new Error('DeepSeek API key is not configured');
    }

    let fullExample = await askForExample(normalizedWord, false);
    fullExample = fullExample
      .replace(/^["'「」『』\[\]]|["'「」『』\[\]]$/g, '')
      .replace(/\[|\]/g, '')
      .trim();

    const { cantonese: cantonesePart, japanese: japanesePart } = splitExampleReply(fullExample);
    if (!cantonesePart || plainChars(cantonesePart) === plainChars(normalizedWord)) {
      return { cantonese: '', japanese: '', full: '' };
    }

    const example = {
      cantonese: cantonesePart,
      japanese: japanesePart,
      full: fullExample,
    };
    await savePhraseExample(normalizedWord, example);
    return example;
  } catch (error) {
    console.error('Example sentence generation error:', error);
    return {
      cantonese: '',
      japanese: '',
      full: '',
    };
  }
}

function logLookup(direction: string, asked: string, answer: string) {
  const url = process.env.LOOKUP_LOG_URL;
  const token = process.env.LOOKUP_LOG_TOKEN;
  if (!url || !token || !asked) return;
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lookupLog: true,
      token,
      route: '音れん',
      direction,
      asked: String(asked).slice(0, 500),
      answer: String(answer || '').slice(0, 1500),
    }),
  }).catch(() => {});
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phrase } = body;
    
    if (!phrase) {
      return NextResponse.json({ error: 'Phrase is required' }, { status: 400 });
    }
    
    const parsed = parseLookupQuestion(phrase);
    let cantonesePhrase = phrase;
    let originalJapanese: string | null = null;
    const containsKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(phrase);
    console.log('🔍 テキスト判定:', {
      phrase: phrase.substring(0, 50),
      intent: parsed.intent,
      target: parsed.target.substring(0, 50),
    });

    if (parsed.speakText) {
      cantonesePhrase = parsed.speakText;
      console.log('📝 質問の中身を広東語として処理:', cantonesePhrase);
    } else if (parsed.translateText || isJapaneseText(phrase)) {
      const toTranslate = parsed.translateText || phrase;
      try {
        console.log('🌐 日本語を検出、翻訳開始...', { toTranslate: toTranslate.substring(0, 50) });
        cantonesePhrase = await translateJapaneseToCantonese(toTranslate);
        originalJapanese = toTranslate;
        console.log('✅ 翻訳完了:', { 
          original: phrase.substring(0, 50), 
          translated: cantonesePhrase.substring(0, 50) 
        });

        if (!containsKana) {
          const cantoneseIndicators = /[呀啦喺咁嘅冇哋唔嗰嚟噉咗嘢佢咩囉喎]/;
          const punctuationRemovalRegex = /[\p{P}\p{S}\s]/gu;
          const normalizedOriginal = phrase.replace(punctuationRemovalRegex, '');
          const normalizedTranslated = cantonesePhrase.replace(punctuationRemovalRegex, '');

          let similarity = 0;
          if (normalizedOriginal.length > 0 && normalizedTranslated.length > 0) {
            const originalChars = Array.from(normalizedOriginal);
            const translatedChars = Array.from(normalizedTranslated);
            const minLength = Math.min(originalChars.length, translatedChars.length);
            let matchCount = 0;
            for (let i = 0; i < minLength; i++) {
              if (originalChars[i] === translatedChars[i]) {
                matchCount++;
              }
            }
            similarity = minLength > 0 ? matchCount / minLength : 0;
          }

          const isMostlyUnchanged =
            normalizedOriginal.length > 0 &&
            normalizedTranslated.length > 0 &&
            (
              normalizedOriginal === normalizedTranslated ||
              normalizedOriginal.includes(normalizedTranslated) ||
              normalizedTranslated.includes(normalizedOriginal) ||
              similarity >= 0.95
            );

          if (
            cantoneseIndicators.test(phrase) ||
            (phrase.length >= 20 && isMostlyUnchanged)
          ) {
            console.warn('🔁 日本語判定をキャンセル: 広東語特有のパターンを検出', {
              phrasePreview: phrase.substring(0, 60),
              normalizedOriginalLength: normalizedOriginal.length,
              normalizedTranslatedLength: normalizedTranslated.length,
              similarity,
              isMostlyUnchanged,
            });
            originalJapanese = null;
            cantonesePhrase = phrase;
          }
        }
      } catch (error) {
        console.error('❌ 翻訳失敗:', error);
        return NextResponse.json({ 
          error: '翻訳に失敗しました。日本語テキストを広東語に翻訳できませんでした。',
          jyutping: '',
          katakana: '',
          jyutpingMulti: '',
          katakanaMulti: '',
          exampleCantonese: '翻訳エラーが発生しました',
          exampleJapanese: phrase,
          exampleFull: '翻訳エラーが発生しました'
        }, { status: 500 });
      }
    } else {
      console.log('📝 広東語テキストとして処理');
    }
    
    const results = findAllJyutpingsAndKatakanaForPhrase(cantonesePhrase);
    const contextReadings = pickContextReadings(cantonesePhrase, originalJapanese || '');
    
    const jyutpingArray: string[] = [];
    const jyutpingMultiArray: string[] = [];
    const katakanaArray: string[] = [];
    const katakanaMultiArray: string[] = [];
    
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      let jyutpings = result[1] as string[];
      let katakanas = result[2] as string[];
      const context = contextReadings.get(i);
      if (context) {
        const tone = context.jyutping.replace(/\D/g, '');
        const kana = `${context.kana}${tone}`;
        jyutpings = [context.jyutping, ...jyutpings.filter((item) => item !== context.jyutping)];
        katakanas = [kana, ...katakanas.filter((item) => item !== kana)];
      }
      
      jyutpingArray.push(jyutpings[0]);
      jyutpingMultiArray.push(jyutpings.length > 1 ? jyutpings.slice(1).join("・") : "無し");
      katakanaArray.push(katakanas[0]);
      katakanaMultiArray.push(katakanas.length > 1 ? katakanas.slice(1).join("・") : "無し");
    }
    
    const jyutpingResult = jyutpingArray.join("・");
    const katakanaResult = katakanaArray.join("・");
    
    // 例文生成（翻訳された広東語テキストを使用、元の日本語テキストも渡す）
    const exampleData = await generateExampleSentence(cantonesePhrase, originalJapanese);

    let japaneseTranslation = originalJapanese || '';
    if (!japaneseTranslation) {
      try {
        japaneseTranslation = await translateCantoneseToJapanese(cantonesePhrase);
      } catch (error) {
        console.error('日本語訳の取得に失敗（粤ピン結果は返却）:', error);
        japaneseTranslation = '翻訳に失敗しました';
      }
    }
    if (!japaneseTranslation || !japaneseTranslation.trim()) {
      japaneseTranslation = '翻訳に失敗しました';
    }

    const exampleJapanese = exampleData.japanese || '';

    const overrides = await listActiveOverrides();
    const correction = overrideForPhrase(overrides, cantonesePhrase);
    let loggedJyutping = jyutpingResult;
    let loggedKana = katakanaResult;
    let loggedJapanese = japaneseTranslation;
    if (correction?.readings?.length) {
      loggedJyutping = correction.readings.map((row) => row.jyutping).join('・');
      loggedKana = correction.readings.map((row) => row.kana).join('・');
    }
    if (correction?.japanese) loggedJapanese = correction.japanese;

    const loggedAnswer = originalJapanese
      ? [cantonesePhrase, loggedKana, loggedJyutping].filter(Boolean).join('\n')
      : [loggedKana, loggedJyutping, loggedJapanese ? '翻訳：' + loggedJapanese : ''].filter(Boolean).join('\n');
    logLookup(originalJapanese ? '日→広' : '広→日', phrase, loggedAnswer);
    await insertLookupEvent({
      route: '音れん',
      direction: originalJapanese ? '日→広' : '広→日',
      input: phrase,
      output: loggedAnswer,
    });

    return NextResponse.json({
      jyutping: loggedJyutping,
      katakana: loggedKana,
      jyutpingMulti: jyutpingMultiArray.join("・"),
      katakanaMulti: katakanaMultiArray.join("・"),
      exampleCantonese: exampleData.cantonese,
      exampleJapanese: exampleJapanese,
      exampleFull: exampleData.full,
      originalText: originalJapanese || null,
      translatedText: originalJapanese ? cantonesePhrase : null,
      readingText: parsed.speakText,
      japaneseTranslation: loggedJapanese || ''
    });
  } catch (error) {
    console.error('Error processing phrase:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
