/**
 * ⚠️ 重要：このファイルはメインページ（ホームページ）の全機能を含みます
 * 
 * このファイルは意図しない変更を防ぐため保護されています。
 * マージや自動修正時には注意が必要です。
 * 
 * このファイルには以下の重要な機能が含まれています：
 * - カテゴリー・単語表示機能
 * - 音声再生機能
 * - 検索機能
 * - 学習モード
 * - お気に入り機能
 * - ユーザー設定（メニュー、プラン表示など）
 * - Note記事連携機能
 * 
 * 変更する場合は必ず以下を確認してください：
 * - 変更内容が正しいか
 * - 既存の機能が壊れていないか
 * - 過去のコミット履歴で意図しない変更が入っていないか
 * 
 * このファイルを簡易版に戻したり、主要機能を削除しないでください。
 */

'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import HiddenModeOverlay from '../components/interpreter/HiddenModeOverlay';
import SettingsPortal from '../components/settings/SettingsPortal';
import TeacherMailFloat from '../components/settings/TeacherMailFloat';
import InterpreterDirectionFloat from '../components/interpreter/InterpreterDirectionFloat';
import SlangAlignedReading, { SlangBookmarkRow } from '../components/SlangAlignedReading';
import { forgetLineEntry, readRememberedLineEntry, rememberLineEntry, safeLineEntryPath } from '@/lib/line-entry';
import PhraseAudioButton from '../components/PhraseAudioButton';
import { GeoHomeDefinition, GeoHomeFaq } from '../components/GeoHome';
import {
  CONVERSION_CHAR_LIMIT,
  CONVERSION_DAILY_LIMIT,
  guestUsageToday,
  readGuestUsage,
  recordGuestUsage,
  type ConversionDirection,
  type ConversionLimitReason,
} from '@/lib/conversion-limits';
import {
  collapseInterpreterTurns,
  correctInterpreterTranslation,
  getInterpreterAsrLang,
  isInterpreterClauseReady,
  mergeInterpreterTranscript,
  normalizeInterpreterTranscript,
  unspokenInterpreterTail,
  type InterpreterDirection,
} from '@/lib/interpreter-direction';
import categoriesData from '@/data/categories.json';
import noteCategoriesData from '@/data/note-categories.json';

interface SearchResult {
  jyutping: string;
  katakana: string;
  jyutpingMulti: string;
  katakanaMulti: string;
  audioBase64?: string;
  exampleCantonese?: string;
  exampleJapanese?: string;
  exampleFull?: string;
  exampleAudioBase64?: string;
  originalText?: string | null;
  translatedText?: string | null;
  readingText?: string | null;
  japaneseTranslation?: string | null;
}

type PhraseBookmark = {
  phrase: string;
  source: 'cantonese' | 'japanese';
  query: string;
  translation: string;
};

function bookmarkTranslationText(value: unknown) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (!text || text.includes('翻訳に失敗')) return '';
  return text;
}

function looksJapaneseText(text: string) {
  return /[\u3040-\u309f\u30a0-\u30ff]/.test(text);
}

function looksCantoneseText(text: string) {
  return /[\u4e00-\u9fff]/.test(text) && !looksJapaneseText(text);
}

function canonicalizePhraseBookmark(item: PhraseBookmark): PhraseBookmark {
  const phrase = item.phrase;
  const query = item.query;
  const translation = item.translation;
  if (looksJapaneseText(phrase) && looksCantoneseText(translation)) {
    return { phrase: translation, source: 'cantonese', query: translation, translation: phrase };
  }
  if (looksCantoneseText(phrase) && looksJapaneseText(query) && query !== phrase) {
    return { phrase, source: 'cantonese', query: phrase, translation: query };
  }
  if (looksCantoneseText(phrase) && looksJapaneseText(translation)) {
    return { phrase, source: 'cantonese', query: phrase, translation };
  }
  return item;
}

function normalizePhraseBookmark(item: { phrase?: unknown; source?: unknown; query?: unknown; translation?: unknown } | null): PhraseBookmark | null {
  if (!item || typeof item.phrase !== 'string') return null;
  const phrase = item.phrase.trim();
  if (!phrase) return null;
  const source = item.source === 'japanese' ? 'japanese' : 'cantonese';
  const query = typeof item.query === 'string' && item.query.trim() ? item.query.trim() : phrase;
  return canonicalizePhraseBookmark({
    phrase,
    source,
    query,
    translation: bookmarkTranslationText(item.translation),
  });
}

interface Word {
  chinese: string;
  japanese: string;
  jyutping?: string; // Note記事から取得した場合は必須
  katakana?: string; // Note記事から取得した場合は必須
}

interface PracticeGroup {
  name: string;
  words: Word[];
}

type InterpreterVoiceOption = 'female' | 'male';
type CalculatorOperator = '+' | '-' | '×' | '÷';
type CurrencyBase = 'HKD' | 'JPY';
type WeightBase = 'kg' | 'catty' | 'tael' | 'gram' | 'lb' | 'oz';
type LengthBase = 'inch' | 'yard' | 'meter' | 'centimeter' | 'millimeter';
type AreaBase = 'squareInch' | 'squareFoot' | 'squareMeter' | 'tsubo' | 'tatami';
type DistanceBase = 'foot' | 'mile' | 'kilometer';
type ConversionPanel = 'currency' | 'weight' | 'lengthImperial' | 'area' | 'distance';

const HK_CATTI_IN_KG = 0.60478982;
const POUND_IN_KG = 0.45359237;
const FOOT_IN_CM = 30.48;
const INCH_IN_CM = 2.54;
const OUNCE_IN_KG = 0.028349523125;
const TAEL_IN_KG = 0.037799411375;
const INCH_IN_METERS = 0.0254;
const FOOT_IN_METERS = 0.3048;
const YARD_IN_METERS = 0.9144;
const MILE_IN_METERS = 1609.344;
const KILOMETER_IN_METERS = 1000;
const SQUARE_INCH_IN_M2 = INCH_IN_METERS * INCH_IN_METERS;
const SQUARE_FOOT_IN_M2 = FOOT_IN_METERS * FOOT_IN_METERS;
const TSUBO_IN_M2 = 3.305785;
const TATAMI_IN_M2 = 1.653;

const LENGTH_UNIT_TO_METERS: Record<LengthBase, number> = {
  inch: INCH_IN_METERS,
  yard: YARD_IN_METERS,
  meter: 1,
  centimeter: 0.01,
  millimeter: 0.001,
};

const LENGTH_BUTTONS: Array<{ unit: LengthBase; primary: string; secondary: string }> = [
  { unit: 'meter', primary: '公尺', secondary: 'm' },
  { unit: 'centimeter', primary: '公分', secondary: 'cm' },
  { unit: 'millimeter', primary: '公釐', secondary: 'mm' },
  { unit: 'inch', primary: '吋', secondary: 'in' },
  { unit: 'yard', primary: '碼', secondary: 'yard' },
];

const LENGTH_LABEL_MAP = LENGTH_BUTTONS.reduce<Record<LengthBase, { primary: string; secondary: string }>>(
  (acc, item) => {
    acc[item.unit] = { primary: item.primary, secondary: item.secondary };
    return acc;
  },
  {} as Record<LengthBase, { primary: string; secondary: string }>
);

const LENGTH_UNIT_FRACTIONS: Record<LengthBase, number> = {
  meter: 4,
  centimeter: 2,
  millimeter: 1,
  inch: 4,
  yard: 4,
};

const AREA_UNIT_TO_M2: Record<AreaBase, number> = {
  squareInch: SQUARE_INCH_IN_M2,
  squareFoot: SQUARE_FOOT_IN_M2,
  squareMeter: 1,
  tsubo: TSUBO_IN_M2,
  tatami: TATAMI_IN_M2,
};

const AREA_BUTTONS: Array<{ unit: AreaBase; primary: string; secondary: string }> = [
  { unit: 'squareInch', primary: '平方吋', secondary: 'in²' },
  { unit: 'squareFoot', primary: '平方呎', secondary: 'ft²' },
  { unit: 'squareMeter', primary: '平方米', secondary: 'm²' },
  { unit: 'tsubo', primary: '日坪', secondary: 'tsubo' },
  { unit: 'tatami', primary: '日畳', secondary: 'tatami' },
];

const AREA_LABEL_MAP = AREA_BUTTONS.reduce<Record<AreaBase, { primary: string; secondary: string }>>(
  (acc, item) => {
    acc[item.unit] = { primary: item.primary, secondary: item.secondary };
    return acc;
  },
  {} as Record<AreaBase, { primary: string; secondary: string }>
);

const AREA_UNIT_FRACTIONS: Record<AreaBase, number> = {
  squareInch: 4,
  squareFoot: 4,
  squareMeter: 4,
  tsubo: 4,
  tatami: 4,
};

const DISTANCE_UNIT_TO_METERS: Record<DistanceBase, number> = {
  foot: FOOT_IN_METERS,
  mile: MILE_IN_METERS,
  kilometer: KILOMETER_IN_METERS,
};

const DISTANCE_BUTTONS: Array<{ unit: DistanceBase; primary: string; secondary: string }> = [
  { unit: 'foot', primary: '英呎', secondary: 'ft' },
  { unit: 'mile', primary: '英里', secondary: 'mi' },
  { unit: 'kilometer', primary: '公里', secondary: 'km' },
];

const DISTANCE_LABEL_MAP = DISTANCE_BUTTONS.reduce<Record<DistanceBase, { primary: string; secondary: string }>>(
  (acc, item) => {
    acc[item.unit] = { primary: item.primary, secondary: item.secondary };
    return acc;
  },
  {} as Record<DistanceBase, { primary: string; secondary: string }>
);

const DISTANCE_UNIT_FRACTIONS: Record<DistanceBase, number> = {
  foot: 4,
  mile: 6,
  kilometer: 4,
};

const WEIGHT_UNIT_TO_KG: Record<WeightBase, number> = {
  kg: 1,
  catty: HK_CATTI_IN_KG,
  tael: TAEL_IN_KG,
  gram: 0.001,
  lb: POUND_IN_KG,
  oz: OUNCE_IN_KG,
};

const WEIGHT_BUTTONS: Array<{ unit: WeightBase; primary: string; secondary: string }> = [
  { unit: 'kg', primary: '公斤', secondary: 'kg' },
  { unit: 'catty', primary: '斤', secondary: 'catty' },
  { unit: 'tael', primary: '兩', secondary: 'tael' },
  { unit: 'gram', primary: '克', secondary: 'g' },
  { unit: 'lb', primary: '磅', secondary: 'pound' },
  { unit: 'oz', primary: '安士', secondary: 'oz' },
];

const WEIGHT_LABEL_MAP = WEIGHT_BUTTONS.reduce<Record<WeightBase, { primary: string; secondary: string }>>(
  (acc, item) => {
    acc[item.unit] = { primary: item.primary, secondary: item.secondary };
    return acc;
  },
  {} as Record<WeightBase, { primary: string; secondary: string }>
);

const WEIGHT_UNIT_FRACTIONS: Record<WeightBase, number> = {
  kg: 3,
  catty: 3,
  tael: 3,
  gram: 0,
  lb: 3,
  oz: 3,
};

const formatCalculatorDisplayValue = (value: string): string => {
  if (!value) {
    return '0';
  }

  const sanitized = value.replace(/,/g, '').trim();

  if (sanitized === '') {
    return '0';
  }

  if (sanitized === '.' || sanitized === '-.' || sanitized === '-0.') {
    return sanitized.startsWith('-') ? '-0.' : '0.';
  }

  if (sanitized === 'Error') {
    return 'Error';
  }

  const negative = sanitized.startsWith('-');
  const normalized = negative ? sanitized.slice(1) : sanitized;
  const [integerPartRaw, decimalPart] = normalized.split('.');
  const integerPart = integerPartRaw || '0';

  const formattedInteger = Number(integerPart).toLocaleString('ja-JP');

  return `${negative ? '-' : ''}${formattedInteger}${decimalPart !== undefined ? `.${decimalPart}` : ''}`;
};

const convertNumberToCantoneseReading = (raw: string): string => {
  if (!raw) return '';

  const digitMap: Record<string, string> = {
    '0': '零',
    '1': '一',
    '2': '二',
    '3': '三',
    '4': '四',
    '5': '五',
    '6': '六',
    '7': '七',
    '8': '八',
    '9': '九',
  };
  const smallUnits = ['', '十', '百', '千'];
  const bigUnits = ['', '萬', '億', '兆'];

  let sanitized = raw.replace(/,/g, '').trim();
  if (!sanitized) return '';

  const isNegative = sanitized.startsWith('-');
  if (isNegative) {
    sanitized = sanitized.slice(1);
  }

  if (!sanitized || sanitized === '.' || sanitized === '-.') {
    return isNegative ? '負零' : '零';
  }

  const [integerPartRaw, decimalPart] = sanitized.split('.');
  const integerPart = integerPartRaw.replace(/^0+/, '') || '0';

  const convertGroup = (groupRaw: string): string => {
    const digits = groupRaw.split('');
    const length = digits.length;
    let result = '';
    let zeroPending = false;

    for (let i = 0; i < length; i += 1) {
      const ch = digits[i];
      const digit = Number(ch);
      const unitIndex = length - i - 1;

      if (digit === 0) {
        if (i < length - 1 && digits.slice(i + 1).some((d) => d !== '0')) {
          zeroPending = result !== '';
        }
        continue;
      }

      if (zeroPending) {
        result += '零';
        zeroPending = false;
      }

      // 「十」の前の「一」だけを省略（例：10 → 十、11 → 十一）
      // ただし、他の単位（百、千、萬など）の前の「一」は省略しない
      const isLeadingTen =
        digit === 1 &&
        unitIndex === 1 && // 「十」の単位
        result === '' && // まだ何も追加されていない
        i === 0 && // 最初の桁（10-19の場合は最初の桁が1）
        length === 2; // 2桁の数字（10-19）

      if (!isLeadingTen) {
        result += digitMap[ch] ?? ch;
      }

      if (unitIndex > 0) {
        result += smallUnits[unitIndex];
      }
    }

    return result;
  };

  const groups: string[] = [];
  let remaining = integerPart;
  while (remaining.length > 4) {
    groups.unshift(remaining.slice(-4));
    remaining = remaining.slice(0, -4);
  }
  groups.unshift(remaining);

  let converted = '';
  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];
    const groupValue = Number(group);
    const unitIndex = groups.length - i - 1;

    if (groupValue === 0) {
      if (
        converted &&
        !converted.endsWith('零') &&
        groups.slice(i + 1).some((g) => Number(g) !== 0)
      ) {
        converted += '零';
      }
      continue;
    }

    const groupConverted = convertGroup(group);
    if (groupConverted) {
      if (
        converted &&
        !converted.endsWith('零') &&
        groupValue < 1000 &&
        groupValue > 0
      ) {
        converted += '零';
      }
      converted += groupConverted + bigUnits[unitIndex];
    }
  }

  if (!converted) {
    converted = '零';
  }

  if (decimalPart !== undefined && decimalPart !== '') {
    const decimalConverted = decimalPart
      .split('')
      .map((ch) => digitMap[ch] ?? ch)
      .join('');
    converted += '點' + decimalConverted;
  }

  if (isNegative) {
    converted = '負' + converted;
  }

  return converted;
};

interface Category {
  id: string;
  name: string;
  words?: Word[];
  introContent?: string;
  practiceGroups?: PracticeGroup[];
  style?: string;
}

interface TextLine {
  text: string;
  timestamp: string; // タイムスタンプ（例: "12:40 39s"）
}

export default function Home() {
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [lineGuestEntry, setLineGuestEntry] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [slangReadingText, setSlangReadingText] = useState('');
  const [suppressLegacyReading, setSuppressLegacyReading] = useState(false);
  const [phraseBookmarks, setPhraseBookmarks] = useState<PhraseBookmark[]>([]);
  const [bookmarkReplay, setBookmarkReplay] = useState<{ source: 'cantonese' | 'japanese'; query: string } | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [blueLoading, setBlueLoading] = useState(false);
  const [greenLoading, setGreenLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [currentWords, setCurrentWords] = useState<Word[]>([]);
  const [currentCategory, setCurrentCategory] = useState<Category | null>(null);
  const isNumbersCategory = currentCategory?.id === 'numbers';

  const selectableCategories = useMemo<{ id: string; name: string }[]>(() => {
    const filtered = categories
      .filter((category) => category.id !== 'pronunciation' && !category.id.startsWith('note_'))
      .map((category) => ({ id: category.id, name: category.name }));

    if (categories.some((category) => category.id === 'pronunciation')) {
      return [{ id: 'pronunciation', name: '発音表記について' }, ...filtered];
    }

    return filtered;
  }, [categories]);
  
  // Noteフレーズ機能の状態
  const [showNoteSubCategories, setShowNoteSubCategories] = useState(false);
  const [selectedNoteCategory, setSelectedNoteCategory] = useState<string | null>(null);
  const noteSubCategoryScrollRef = useRef<HTMLDivElement>(null);
  const [showNoteSubLeftArrow, setShowNoteSubLeftArrow] = useState(false);
  const [showNoteSubRightArrow, setShowNoteSubRightArrow] = useState(true);
  
  // 長文の場合の粵拼・カタカナ表示/非表示
  const [showPronunciationDetails, setShowPronunciationDetails] = useState(true);
  
  // コピー成功メッセージ表示用
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const [isTranslatingAfterImport, setIsTranslatingAfterImport] = useState(false);
  const [postImportMessage, setPostImportMessage] = useState<string | null>(null);
  const cleanedExampleText = result?.exampleCantonese?.trim() ?? '';
  const exampleJapaneseText = result?.exampleJapanese?.trim() ?? '';
  const cleanedJapaneseTranslation = result?.japaneseTranslation?.trim() ?? '';
  const typedJapanese = result?.originalText?.trim() ?? '';
  const translationLine = typedJapanese || cleanedJapaneseTranslation;

  // 総ボタン数（categories.json から動的集計、管理画面と同期）
  const totalButtons = useMemo(() => {
    try {
      const data: Category[] = (categoriesData as unknown) as Category[]
      let total = 0
      for (const c of data) {
        if (!c || c.id === 'pronunciation') continue
        if (Array.isArray(c.words)) total += c.words.length
        if (Array.isArray(c.practiceGroups)) {
          for (const g of c.practiceGroups) {
            if (g && Array.isArray(g.words)) total += g.words.length
          }
        }
      }
      return total
    } catch {
      return 0
    }
  }, []);

  // ボタンクリック音のオーディオコンテキストとバッファ
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const [isClickSoundEnabled, setIsClickSoundEnabled] = useState(true);
  
  // ノーマルモード用の独立したAudioContext（同時通訳モードと分離）
  const normalModeAudioContextRef = useRef<AudioContext | null>(null);
  
  // 学習モードの状態（デフォルト: false = ノーマルモード）
  const [isLearningMode, setIsLearningMode] = useState(false);
  
  // ノーマルモードでアクティブな単語のID（緑色のボタン）- 1つだけアクティブ
  const [activeWordId, setActiveWordId] = useState<string | null>(null);

  // 通訳モードの音声設定
  const [interpreterCantoneseVoice, setInterpreterCantoneseVoice] = useState<InterpreterVoiceOption>('female');
  const [interpreterMandarinVoice, setInterpreterMandarinVoice] = useState<InterpreterVoiceOption>('female');
  const [isSavingCantoneseVoice, setIsSavingCantoneseVoice] = useState(false);
  const [isSavingMandarinVoice, setIsSavingMandarinVoice] = useState(false);

  const getInterpreterVoiceKey = useCallback((language: 'cantonese' | 'mandarin') => {
    const voice = language === 'cantonese' ? interpreterCantoneseVoice : interpreterMandarinVoice;
    return `${language}-${voice}`;
  }, [interpreterCantoneseVoice, interpreterMandarinVoice]);

  // 数字カテゴリ向けの計算機／単位変換
  const [calculatorDisplay, setCalculatorDisplay] = useState('0');
  const [calculatorStoredValue, setCalculatorStoredValue] = useState<number | null>(null);
  const [calculatorPendingOperator, setCalculatorPendingOperator] = useState<CalculatorOperator | null>(null);
  const [calculatorOverwrite, setCalculatorOverwrite] = useState(true);
  const [calculatorHistory, setCalculatorHistory] = useState<string>('');
  const [calculatorError, setCalculatorError] = useState<string | null>(null);
  const [calculatorRepeatValue, setCalculatorRepeatValue] = useState<number | null>(null);
  const [calculatorRepeatOperator, setCalculatorRepeatOperator] = useState<CalculatorOperator | null>(null);

  const [activeConversionPanel, setActiveConversionPanel] = useState<ConversionPanel | null>(null);
  const [exchangeRate, setExchangeRate] = useState<{ hkdToJpy: number; jpyToHkd: number } | null>(null);
  const [lastRateFetchedAt, setLastRateFetchedAt] = useState<number | null>(null);
  const [isFetchingRate, setIsFetchingRate] = useState(false);
  const [currencyBase, setCurrencyBase] = useState<CurrencyBase>('HKD');
  const [weightBase, setWeightBase] = useState<WeightBase>('lb');
  const [lengthBase, setLengthBase] = useState<LengthBase>('inch');
  const [areaBase, setAreaBase] = useState<AreaBase>('squareInch');
  const [distanceBase, setDistanceBase] = useState<DistanceBase>('foot');

  // 設定画面の状態
  const [showSettings, setShowSettings] = useState(false);
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // ユーザーネーム編集の状態
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState(false);
  
  // 会員種別の状態
  const [membershipType, setMembershipType] = useState<'free' | 'subscription' | 'lifetime'>('free');
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [upgradeNotice, setUpgradeNotice] = useState('');
  const [conversionUsage, setConversionUsage] = useState({ chars: 0, daily: 0 });
  const [selectedPlan, setSelectedPlan] = useState<'free' | 'subscription' | 'lifetime' | null>(null);
  const [isDowngrade, setIsDowngrade] = useState(false); // ダウングレードかどうか
  const [selectedCurrency, setSelectedCurrency] = useState<'jpy' | 'hkd'>('jpy'); // 通貨選択（デフォルト: JPY）
  const [couponCode, setCouponCode] = useState(''); // クーポンコード
  const pricingModalScrollRef = useRef<HTMLDivElement>(null);
  const [showPricingModalTopArrow, setShowPricingModalTopArrow] = useState(false);
  const [showPricingModalBottomArrow, setShowPricingModalBottomArrow] = useState(false);
  
  // デフォルトカテゴリー設定の状態
  const [defaultCategoryId, setDefaultCategoryId] = useState<string>('pronunciation'); // デフォルトは「発音表記について」
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [isSavingDefaultCategory, setIsSavingDefaultCategory] = useState(false);
  const categoryPickerScrollRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    if (!showCategoryPicker) {
      return;
    }

    const container = categoryPickerScrollRef.current;
    if (!container) {
      return;
    }

    requestAnimationFrame(() => {
      const activeItem = container.querySelector<HTMLElement>(`[data-category-id="${defaultCategoryId}"]`);
      if (!activeItem) {
        return;
      }

      const targetScrollTop =
        activeItem.offsetTop - Math.max(0, container.clientHeight / 2 - activeItem.offsetHeight / 2);

      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: 'auto',
      });
    });
  }, [showCategoryPicker, defaultCategoryId, selectableCategories]);
  
  useEffect(() => {
    if (!isNumbersCategory) {
      setActiveConversionPanel(null);
      setCalculatorError(null);
      return;
    }
  }, [isNumbersCategory]);

  const fetchExchangeRate = useCallback(
    async ({ force = false, signal }: { force?: boolean; signal?: AbortSignal } = {}) => {
      if (!force) {
        const now = Date.now();
        if (exchangeRate && lastRateFetchedAt && now - lastRateFetchedAt < 1000 * 60 * 30) {
          return;
        }
      }

      if (signal?.aborted) {
        return;
      }

      setIsFetchingRate(true);
      if (force) {
        setExchangeRate(null);
        setLastRateFetchedAt(null);
      }

        try {
          const response = await fetch('https://open.er-api.com/v6/latest/HKD', { signal });
          if (!response.ok) {
            throw new Error(`failed to fetch exchange rate: ${response.status}`);
          }
          const data = await response.json();
          if (signal?.aborted) {
            return;
          }

          const rate = data?.rates?.JPY;
          if (data?.result !== 'success' || typeof rate !== 'number' || !isFinite(rate) || rate <= 0) {
            throw new Error(`unexpected exchange rate payload: ${JSON.stringify(data).slice(0, 200)}`);
          }

          const inverted = 1 / rate;
          setExchangeRate({
            hkdToJpy: rate,
            jpyToHkd: inverted,
          });
          setLastRateFetchedAt(Date.now());
        } catch (error) {
          if ((error as any)?.name !== 'AbortError') {
            console.error('為替レート取得エラー:', error);
          }
        } finally {
        if (!signal?.aborted) {
          setIsFetchingRate(false);
        }
      }
    },
    [exchangeRate, lastRateFetchedAt]
  );

  useEffect(() => {
    if (!isNumbersCategory) {
      return;
    }

    const controller = new AbortController();

    fetchExchangeRate({ signal: controller.signal });

    return () => {
      controller.abort();
      setIsFetchingRate(false);
    };
  }, [isNumbersCategory, fetchExchangeRate]);

  useEffect(() => {
    if (!isNumbersCategory) {
      return;
    }
    if (activeConversionPanel !== 'currency') {
      return;
    }
    if (exchangeRate || isFetchingRate) {
      return;
    }

    fetchExchangeRate();
  }, [activeConversionPanel, exchangeRate, fetchExchangeRate, isFetchingRate, isNumbersCategory]);

  const parsedCalculatorDisplayValue = useMemo(() => {
    const sanitized = calculatorDisplay.replace(/,/g, '');
    const numeric = Number(sanitized);
    return Number.isFinite(numeric) ? numeric : NaN;
  }, [calculatorDisplay]);

  const formattedCalculatorDisplay = useMemo(
    () => formatCalculatorDisplayValue(calculatorDisplay),
    [calculatorDisplay]
  );

  const performCalculation = useCallback(
    (first: number, second: number, operator: CalculatorOperator): number | null => {
      switch (operator) {
        case '+':
          return first + second;
        case '-':
          return first - second;
        case '×':
          return first * second;
        case '÷':
          return second === 0 ? null : first / second;
        default:
          return second;
      }
    },
    []
  );

  const resetCalculator = useCallback(() => {
    setCalculatorDisplay('0');
    setCalculatorStoredValue(null);
    setCalculatorPendingOperator(null);
    setCalculatorOverwrite(true);
    setCalculatorHistory('');
    setCalculatorError(null);
    setCalculatorRepeatValue(null);
    setCalculatorRepeatOperator(null);
  }, []);

  const updateHistoryForSecondOperand = useCallback(
    (nextValue: string) => {
      if (calculatorPendingOperator && calculatorStoredValue !== null) {
        const formattedFirst = formatCalculatorDisplayValue(String(calculatorStoredValue));
        const formattedSecond = formatCalculatorDisplayValue(nextValue);
        setCalculatorHistory(`${formattedFirst} ${calculatorPendingOperator} ${formattedSecond}`);
      } else if (!calculatorPendingOperator) {
        setCalculatorHistory('');
      }
    },
    [calculatorPendingOperator, calculatorStoredValue]
  );

  const handleCalculatorDigit = (digit: string) => {
    setCalculatorError(null);
    setCalculatorDisplay((prev) => {
      if (calculatorOverwrite || prev === '0' || prev === '-0') {
        setCalculatorOverwrite(false);
        const nextValue = prev === '-0' ? `-${digit}` : digit;
        updateHistoryForSecondOperand(nextValue);
        return nextValue;
      }
      setCalculatorOverwrite(false);
      const nextValue = prev + digit;
      updateHistoryForSecondOperand(nextValue);
      return nextValue;
    });
  };

  const handleCalculatorDecimal = () => {
    setCalculatorError(null);
    setCalculatorDisplay((prev) => {
      if (calculatorOverwrite) {
        setCalculatorOverwrite(false);
          const nextValue = '0.';
          updateHistoryForSecondOperand(nextValue);
          return nextValue;
      }
      if (prev.includes('.')) {
        return prev;
      }
        const nextValue = `${prev}.`;
        updateHistoryForSecondOperand(nextValue);
        return nextValue;
    });
  };

  const handleCalculatorOperator = (operator: CalculatorOperator) => {
    setCalculatorError(null);
    setCalculatorRepeatValue(null);
    setCalculatorRepeatOperator(null);

    const currentValue = parsedCalculatorDisplayValue;
    if (!Number.isFinite(currentValue)) {
      setCalculatorError('数値を入力してください');
      return;
    }

    if (calculatorStoredValue === null || calculatorOverwrite) {
      setCalculatorStoredValue(currentValue);
    } else if (calculatorPendingOperator) {
      const computed = performCalculation(calculatorStoredValue, currentValue, calculatorPendingOperator);
      if (computed === null || !Number.isFinite(computed)) {
        setCalculatorError('計算できません');
        resetCalculator();
        return;
      }
      setCalculatorStoredValue(computed);
      setCalculatorDisplay(String(computed));
    }

    setCalculatorPendingOperator(operator);
    setCalculatorOverwrite(true);
    setCalculatorHistory(`${formatCalculatorDisplayValue(String(calculatorStoredValue ?? currentValue))} ${operator}`);
  };

  const handleCalculatorEquals = () => {
    setCalculatorError(null);

    const currentValue = parsedCalculatorDisplayValue;
    if (!Number.isFinite(currentValue)) {
      setCalculatorError('数値を入力してください');
      return;
    }

    let firstOperand: number | null = null;
    let secondOperand: number | null = null;
    let operatorToUse: CalculatorOperator | null = null;

    if (calculatorPendingOperator && calculatorStoredValue !== null) {
      firstOperand = calculatorStoredValue;
      secondOperand = currentValue;
      operatorToUse = calculatorPendingOperator;
      setCalculatorRepeatValue(currentValue);
      setCalculatorRepeatOperator(calculatorPendingOperator);
    } else if (calculatorRepeatOperator && calculatorRepeatValue !== null) {
      firstOperand = currentValue;
      secondOperand = calculatorRepeatValue;
      operatorToUse = calculatorRepeatOperator;
    }

    if (firstOperand === null || secondOperand === null || operatorToUse === null) {
      setCalculatorOverwrite(true);
      setCalculatorHistory('');
      return;
    }

      const computed = performCalculation(firstOperand, secondOperand, operatorToUse);
    if (computed === null || !Number.isFinite(computed)) {
      setCalculatorError('計算できません');
      resetCalculator();
      return;
    }

    setCalculatorDisplay(String(computed));
    setCalculatorStoredValue(null);
    setCalculatorPendingOperator(null);
    setCalculatorOverwrite(true);
      const formattedFirst = formatCalculatorDisplayValue(String(firstOperand));
      const formattedSecond = formatCalculatorDisplayValue(String(secondOperand));
      const formattedResult = formatCalculatorDisplayValue(String(computed));
      setCalculatorHistory(`${formattedFirst} ${operatorToUse} ${formattedSecond} = ${formattedResult}`);
  };

  const handleCalculatorPercent = () => {
    setCalculatorError(null);
    const currentValue = parsedCalculatorDisplayValue;
    if (!Number.isFinite(currentValue)) {
      setCalculatorError('数値を入力してください');
      return;
    }
    const percentValue = currentValue / 100;
    setCalculatorDisplay(String(percentValue));
    setCalculatorOverwrite(true);
  };

  const handleReturnToCalculator = () => {
    setActiveConversionPanel(null);
  };

  const handleCalculatorDelete = () => {
    if (calculatorOverwrite) {
      return;
    }
    setCalculatorDisplay((prev) => {
      if (prev.length <= 1 || (prev.length === 2 && prev.startsWith('-'))) {
        return '0';
      }
      return prev.slice(0, -1);
    });
  };

  const handleCalculatorClear = () => {
    if (calculatorDisplay !== '0' || calculatorError) {
      setCalculatorDisplay('0');
      setCalculatorError(null);
      setCalculatorOverwrite(true);
      setCalculatorHistory('');
      return;
    }
    resetCalculator();
  };

  const calculatorDisplayValue = formattedCalculatorDisplay;

  const formatConversionNumber = useCallback(
    (value: number, fractionDigits = 2) =>
      new Intl.NumberFormat('ja-JP', {
        minimumFractionDigits: 0,
        maximumFractionDigits: fractionDigits,
      }).format(value),
    []
  );

  const currencyResults = useMemo(() => {
    if (!Number.isFinite(parsedCalculatorDisplayValue)) {
      return null;
    }

    const baseValue = parsedCalculatorDisplayValue;

    if (!exchangeRate) {
      return {
        base: currencyBase,
        baseValue,
        targetValue: null,
      };
    }

    if (currencyBase === 'HKD') {
      return {
        base: 'HKD' as const,
        baseValue,
        targetValue: baseValue * exchangeRate.hkdToJpy,
      };
    }

    return {
      base: 'JPY' as const,
      baseValue,
      targetValue: baseValue * exchangeRate.jpyToHkd,
    };
  }, [currencyBase, exchangeRate, parsedCalculatorDisplayValue]);

  const weightResults = useMemo(() => {
    if (!Number.isFinite(parsedCalculatorDisplayValue)) {
      return null;
    }

    const numericValue = parsedCalculatorDisplayValue;
    const factor = WEIGHT_UNIT_TO_KG[weightBase] ?? 1;
    const valueInKg = numericValue * factor;

    return {
      kg: valueInKg,
      catty: valueInKg / HK_CATTI_IN_KG,
      tael: valueInKg / TAEL_IN_KG,
      gram: valueInKg / WEIGHT_UNIT_TO_KG.gram,
      lb: valueInKg / POUND_IN_KG,
      oz: valueInKg / OUNCE_IN_KG,
    };
  }, [parsedCalculatorDisplayValue, weightBase]);

  const lengthImperialResults = useMemo(() => {
    if (!Number.isFinite(parsedCalculatorDisplayValue)) {
      return null;
    }

    const numericValue = parsedCalculatorDisplayValue;
    const factor = LENGTH_UNIT_TO_METERS[lengthBase] ?? 1;
    const valueInMeters = numericValue * factor;

    return {
      meter: valueInMeters,
      centimeter: valueInMeters * 100,
      millimeter: valueInMeters * 1000,
      inch: valueInMeters / INCH_IN_METERS,
      yard: valueInMeters / YARD_IN_METERS,
    };
  }, [lengthBase, parsedCalculatorDisplayValue]);

  const areaResults = useMemo(() => {
    if (!Number.isFinite(parsedCalculatorDisplayValue)) {
      return null;
    }

    const numericValue = parsedCalculatorDisplayValue;
    const factor = AREA_UNIT_TO_M2[areaBase] ?? 1;
    const valueInSquareMeters = numericValue * factor;

    return {
      squareInch: valueInSquareMeters / SQUARE_INCH_IN_M2,
      squareFoot: valueInSquareMeters / SQUARE_FOOT_IN_M2,
      squareMeter: valueInSquareMeters,
      tsubo: valueInSquareMeters / TSUBO_IN_M2,
      tatami: valueInSquareMeters / TATAMI_IN_M2,
    };
  }, [areaBase, parsedCalculatorDisplayValue]);

  const distanceResults = useMemo(() => {
    if (!Number.isFinite(parsedCalculatorDisplayValue)) {
      return null;
    }

    const numericValue = parsedCalculatorDisplayValue;
    const factor = DISTANCE_UNIT_TO_METERS[distanceBase] ?? 1;
    const valueInMeters = numericValue * factor;

    return {
      foot: valueInMeters / FOOT_IN_METERS,
      mile: valueInMeters / MILE_IN_METERS,
      kilometer: valueInMeters / KILOMETER_IN_METERS,
    };
  }, [distanceBase, parsedCalculatorDisplayValue]);

  const displayInfo = useMemo(() => {
    const baseInfo = {
      primaryValue: calculatorDisplayValue,
      primaryLabel: '',
      primarySubLabel: '',
      outputs: [] as Array<{ label: string; subLabel?: string; value: string }>,
      detail: '',
      swapMode: null as 'currency' | 'cycle' | null,
    };

    if (!activeConversionPanel) {
      return baseInfo;
    }

    if (activeConversionPanel === 'currency' && currencyResults) {
      const currencyLabelMap: Record<CurrencyBase, { primary: string; secondary: string }> = {
        HKD: { primary: '香港ドル', secondary: 'HKD' },
        JPY: { primary: '日本円', secondary: 'JPY' },
      };
      const baseMeta = currencyLabelMap[currencyResults.base];
      const targetCurrency = currencyResults.base === 'HKD' ? 'JPY' : 'HKD';
      const targetMeta = currencyLabelMap[targetCurrency as CurrencyBase];

      baseInfo.primaryLabel = baseMeta?.primary ?? currencyResults.base;
      baseInfo.primarySubLabel = baseMeta?.secondary ?? currencyResults.base;
      baseInfo.primaryValue = formatConversionNumber(currencyResults.baseValue, 2);
      baseInfo.outputs = [
        {
          label: targetMeta?.primary ?? targetCurrency,
          subLabel: targetMeta?.secondary ?? targetCurrency,
          value:
            currencyResults.targetValue != null ? formatConversionNumber(currencyResults.targetValue, 2) : '---',
        },
      ];
      baseInfo.detail =
        exchangeRate != null
          ? currencyResults.base === 'HKD'
            ? `1 ${currencyLabelMap.HKD.primary} = ${formatConversionNumber(exchangeRate.hkdToJpy, 4)} ${currencyLabelMap.JPY.primary}`
            : `1 ${currencyLabelMap.JPY.primary} = ${formatConversionNumber(exchangeRate.jpyToHkd, 4)} ${currencyLabelMap.HKD.primary}`
          : '';
      baseInfo.swapMode = 'currency';
      return baseInfo;
    }

    if (activeConversionPanel === 'weight' && weightResults) {
      const baseMeta = WEIGHT_LABEL_MAP[weightBase];
      const baseValue = weightResults[weightBase];

      baseInfo.primaryLabel = baseMeta?.primary ?? '';
      baseInfo.primarySubLabel = baseMeta?.secondary ?? '';
      baseInfo.primaryValue = formatConversionNumber(
        baseValue,
        WEIGHT_UNIT_FRACTIONS[weightBase] ?? 3
      );
      baseInfo.outputs = WEIGHT_BUTTONS.filter(({ unit }) => unit !== weightBase).map(
        ({ unit, primary, secondary }) => ({
          label: primary,
          subLabel: secondary,
          value: formatConversionNumber(weightResults[unit], WEIGHT_UNIT_FRACTIONS[unit] ?? 3),
        })
      );
      baseInfo.swapMode = 'cycle';
      return baseInfo;
    }

    if (activeConversionPanel === 'lengthImperial' && lengthImperialResults) {
      const baseMeta = LENGTH_LABEL_MAP[lengthBase];
      const baseValue = lengthImperialResults[lengthBase];

      baseInfo.primaryLabel = baseMeta?.primary ?? '';
      baseInfo.primarySubLabel = baseMeta?.secondary ?? '';
      baseInfo.primaryValue = formatConversionNumber(
        baseValue,
        LENGTH_UNIT_FRACTIONS[lengthBase] ?? 3
      );
      baseInfo.outputs = LENGTH_BUTTONS.filter(({ unit }) => unit !== lengthBase).map(
        ({ unit, primary, secondary }) => ({
          label: primary,
          subLabel: secondary,
          value: formatConversionNumber(
            lengthImperialResults[unit],
            LENGTH_UNIT_FRACTIONS[unit] ?? 3
          ),
        })
      );
      baseInfo.swapMode = 'cycle';
      return baseInfo;
    }

    if (activeConversionPanel === 'area' && areaResults) {
      const baseMeta = AREA_LABEL_MAP[areaBase];
      const baseValue = areaResults[areaBase];

      baseInfo.primaryLabel = baseMeta?.primary ?? '';
      baseInfo.primarySubLabel = baseMeta?.secondary ?? '';
      baseInfo.primaryValue = formatConversionNumber(
        baseValue,
        AREA_UNIT_FRACTIONS[areaBase] ?? 4
      );
      baseInfo.outputs = AREA_BUTTONS.filter(({ unit }) => unit !== areaBase).map(
        ({ unit, primary, secondary }) => ({
          label: primary,
          subLabel: secondary,
          value: formatConversionNumber(areaResults[unit], AREA_UNIT_FRACTIONS[unit] ?? 4),
        })
      );
      baseInfo.swapMode = 'cycle';
      return baseInfo;
    }

    if (activeConversionPanel === 'distance' && distanceResults) {
      const baseMeta = DISTANCE_LABEL_MAP[distanceBase];
      const baseValue = distanceResults[distanceBase];

      baseInfo.primaryLabel = baseMeta?.primary ?? '';
      baseInfo.primarySubLabel = baseMeta?.secondary ?? '';
      baseInfo.primaryValue = formatConversionNumber(
        baseValue,
        DISTANCE_UNIT_FRACTIONS[distanceBase] ?? 4
      );
      baseInfo.outputs = DISTANCE_BUTTONS.filter(({ unit }) => unit !== distanceBase).map(
        ({ unit, primary, secondary }) => ({
          label: primary,
          subLabel: secondary,
          value: formatConversionNumber(
            distanceResults[unit],
            DISTANCE_UNIT_FRACTIONS[unit] ?? 4
          ),
        })
      );
      baseInfo.swapMode = 'cycle';
      return baseInfo;
    }

    return baseInfo;
  }, [
    activeConversionPanel,
    areaBase,
    areaResults,
    calculatorDisplayValue,
    currencyResults,
    distanceBase,
    distanceResults,
    exchangeRate,
    formatConversionNumber,
    lengthBase,
    lengthImperialResults,
    weightBase,
    weightResults,
  ]);

  const clearButtonLabel = calculatorDisplay !== '0' || calculatorError ? 'C' : 'AC';

  const calculatorGridLayout = useMemo<CalculatorGridItem[][]>(
    () => [
      [
        { key: 'unit-length-meter', type: 'conversion', shortcutKey: 'length-meter' },
        { key: 'unit-length-centimeter', type: 'conversion', shortcutKey: 'length-centimeter' },
        { key: 'unit-length-millimeter', type: 'conversion', shortcutKey: 'length-millimeter' },
        { key: 'unit-length-inch', type: 'conversion', shortcutKey: 'length-inch' },
        { key: 'unit-length-yard', type: 'conversion', shortcutKey: 'length-yard' },
      ],
      [
        { key: 'unit-area-squareInch', type: 'conversion', shortcutKey: 'area-squareInch' },
        { key: 'unit-area-squareFoot', type: 'conversion', shortcutKey: 'area-squareFoot' },
        { key: 'unit-area-squareMeter', type: 'conversion', shortcutKey: 'area-squareMeter' },
        { key: 'unit-area-tsubo', type: 'conversion', shortcutKey: 'area-tsubo' },
        { key: 'unit-area-tatami', type: 'conversion', shortcutKey: 'area-tatami' },
      ],
      [
        { key: 'unit-distance-foot', type: 'conversion', shortcutKey: 'distance-foot' },
        { key: 'unit-distance-mile', type: 'conversion', shortcutKey: 'distance-mile' },
        { key: 'unit-distance-kilometer', type: 'conversion', shortcutKey: 'distance-kilometer' },
        { key: 'panel-currency-main', type: 'panel', panel: 'currency', label: '貨幣\nrate' },
        { key: 'unit-weight-kg', type: 'conversion', shortcutKey: 'weight-kg' },
      ],
      [
        { key: 'function-clear', type: 'function', action: 'clear', label: clearButtonLabel },
        { key: 'function-delete', type: 'function', action: 'delete', label: '⌫', isDeleteButton: true },
          { key: 'function-return', type: 'function', action: 'returnToCalculator', label: '計算機' },
        { key: 'operator-divide', type: 'operator', operator: '÷', label: '÷' },
        { key: 'unit-weight-catty', type: 'conversion', shortcutKey: 'weight-catty' },
      ],
      [
        { key: 'digit-7', type: 'digit', digit: '7' },
        { key: 'digit-8', type: 'digit', digit: '8' },
        { key: 'digit-9', type: 'digit', digit: '9' },
        { key: 'operator-multiply', type: 'operator', operator: '×', label: '×' },
        { key: 'unit-weight-tael', type: 'conversion', shortcutKey: 'weight-tael' },
      ],
      [
        { key: 'digit-4', type: 'digit', digit: '4' },
        { key: 'digit-5', type: 'digit', digit: '5' },
        { key: 'digit-6', type: 'digit', digit: '6' },
        { key: 'operator-minus', type: 'operator', operator: '-', label: '－' },
        { key: 'unit-weight-gram', type: 'conversion', shortcutKey: 'weight-gram' },
      ],
      [
        { key: 'digit-1', type: 'digit', digit: '1' },
        { key: 'digit-2', type: 'digit', digit: '2' },
        { key: 'digit-3', type: 'digit', digit: '3' },
        { key: 'operator-plus', type: 'operator', operator: '+', label: '＋' },
        { key: 'unit-weight-lb', type: 'conversion', shortcutKey: 'weight-lb' },
      ],
      [
        { key: 'speak', type: 'speak', label: '發音' },
        { key: 'digit-0', type: 'digit', digit: '0' },
        { key: 'decimal', type: 'decimal', label: '.' },
        { key: 'equal', type: 'equal', label: '=' },
        { key: 'unit-weight-oz', type: 'conversion', shortcutKey: 'weight-oz' },
      ],
    ],
    [clearButtonLabel]
  );

  // デバッグ情報の状態
  const [debugInfo, setDebugInfo] = useState<any>(null);
  const [loadingDebugInfo, setLoadingDebugInfo] = useState(false);

  // アカウントメニュー表示
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [colorTheme, setColorTheme] = useState<'dark' | 'light'>('dark');
  
  // お気に入りの状態
  const [favorites, setFavorites] = useState<Set<string>>(new Set()); // "categoryId:wordChinese" 形式
  const [loadingFavorites, setLoadingFavorites] = useState(false);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const longPressWordRef = useRef<{word: Word, categoryId: string} | null>(null);

  // 隠しモード（同時通訳モード）の状態
  const [isHiddenMode, setIsHiddenMode] = useState(false);
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const volumeLogoRef = useRef<HTMLImageElement | null>(null);
  const isPlayingSoundRef = useRef(false);
  const [showTitle, setShowTitle] = useState(false);
  const titleAudioRef = useRef<HTMLAudioElement | null>(null);
  
  // 言語切り替えの状態（'cantonese' | 'mandarin'）
  const [translationLanguage, setTranslationLanguage] = useState<'cantonese' | 'mandarin'>('cantonese');
  const [interpreterDirection, setInterpreterDirection] = useState<InterpreterDirection>('ja-to-target');
  const interpreterDirectionRef = useRef<InterpreterDirection>('ja-to-target');
  const titleClickCountRef = useRef(0);
  const titleClickTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isButtonRotating, setIsButtonRotating] = useState(false);
  
  // 広東語エリアの回転状態（デフォルト: true = 180度回転）
  const [isTranslationAreaRotated, setIsTranslationAreaRotated] = useState(true);
  const translationAreaClickCountRef = useRef(0);
  const translationAreaClickTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isTranslationAreaRotating, setIsTranslationAreaRotating] = useState(false);
  const translationAreaRotationDirectionRef = useRef<'forward' | 'reverse'>('forward');
  
  // 音声認識の状態
  const [recognizedText, setRecognizedText] = useState('');
  const [finalText, setFinalText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [recognizedTextLines, setRecognizedTextLines] = useState<TextLine[]>([]); // タイムスタンプ付きテキスト行
  const [translatedTextLines, setTranslatedTextLines] = useState<TextLine[]>([]); // タイムスタンプ付き広東語翻訳行
  const [interpreterHistory, setInterpreterHistory] = useState<Array<{ id: string; source: string; translation: string }>>([]);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);
  const translateDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const translateAbortControllerRef = useRef<AbortController | null>(null);
  
  // 同時通訳モード用の音声再生とミュート状態
  const simultaneousModeAudioRef = useRef<HTMLAudioElement | null>(null);
  const interpreterAudioUrlRef = useRef<string | null>(null);
  const spokenInterpreterSourcesRef = useRef<Set<string>>(new Set());
  const interpreterSpeakQueueRef = useRef<string[]>([]);
  const interpreterSpeakBusyRef = useRef(false);
  const isSimultaneousAudioUnlockedRef = useRef(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showButtons, setShowButtons] = useState(false);
  const [buttonsAnimated, setButtonsAnimated] = useState(false);
  const [hoveredButton, setHoveredButton] = useState<'hand' | 'mic' | 'mute' | null>(null);
  const [showHelpPopups, setShowHelpPopups] = useState(false); // モバイルでヘルプを表示するかどうか
  const lastTranslatedTextRef = useRef<string>('');
  const lastProcessedFinalTextRef = useRef<string>('');
  const recognizedFinalTextRef = useRef<string>('');
  const displayedTranslateSourceRef = useRef<string>('');
  const applyInterpreterRecognitionRef = useRef<(finalChunk: string, interimChunk: string) => void>(() => {});
  
  // 音声出力デバイスの管理
  const [currentAudioOutputDevice, setCurrentAudioOutputDevice] = useState<string>('');
  const audioElementsToUpdateRef = useRef<HTMLAudioElement[]>([]);

  // 音声出力デバイスを設定する関数
  const setAudioOutputDevice = async (deviceId: string, audioElement: HTMLAudioElement) => {
    if (!audioElement) return;
    
    // setSinkIdがサポートされているか確認（Chrome/Edgeのみ）
    if (typeof (audioElement as any).setSinkId === 'function') {
      try {
        await (audioElement as any).setSinkId(deviceId);
        console.log(`🔊 音声出力デバイス設定成功: ${deviceId || 'デフォルト'}`);
      } catch (err) {
        console.error('音声出力デバイス設定エラー:', err);
      }
    }
  };

  // すべての音声要素に出力デバイスを適用
  const updateAllAudioOutputs = async (deviceId: string) => {
    const elements = [
      simultaneousModeAudioRef.current,
      normalModeAudioRef.current,
      audioRef.current,
      exampleAudioRef.current,
    ].filter(Boolean) as HTMLAudioElement[];

    for (const element of elements) {
      await setAudioOutputDevice(deviceId, element);
    }
  };

  // 音声出力デバイスの監視と自動切り替え
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) return;

    const updateAudioOutputDevices = async () => {
      try {
        // 利用可能なデバイスを取得
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioOutputs = devices.filter(d => d.kind === 'audiooutput');
        
        console.log('🔊 利用可能な音声出力デバイス:', audioOutputs.map(d => ({
          deviceId: d.deviceId,
          label: d.label,
          groupId: d.groupId
        })));

        // Bluetoothデバイスを優先的に選択
        const bluetoothDevice = audioOutputs.find(d => 
          d.label.toLowerCase().includes('bluetooth') ||
          d.label.toLowerCase().includes('airpods') ||
          d.label.toLowerCase().includes('wireless')
        );

        const preferredDeviceId = bluetoothDevice?.deviceId || '';
        
        console.log(`🎧 優先デバイス: ${bluetoothDevice ? bluetoothDevice.label : 'デフォルト（本体スピーカー）'}`);

        if (preferredDeviceId !== currentAudioOutputDevice) {
          setCurrentAudioOutputDevice(preferredDeviceId);
          await updateAllAudioOutputs(preferredDeviceId);
        }
      } catch (err) {
        console.error('音声出力デバイス取得エラー:', err);
      }
    };

    // 初回実行
    updateAudioOutputDevices();

    // デバイス変更を監視
    if (navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', updateAudioOutputDevices);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', updateAudioOutputDevices);
      };
    }
  }, [currentAudioOutputDevice]);

  useEffect(() => {
    if (!isHiddenMode) {
      isSimultaneousAudioUnlockedRef.current = false;
    }
  }, [isHiddenMode]);

  const resetAudioElement = (audio: HTMLAudioElement | null) => {
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    audio.onloadeddata = null;
    audio.onended = null;
    audio.onerror = null;
    audio.removeAttribute('src');
    try {
      audio.load();
    } catch {
      // 一部ブラウザではloadで例外が発生する場合があるが無視して問題ない
    }
  };

  const playAudioFromStart = (audio: HTMLAudioElement, onError?: (error: unknown) => void) => {
    let started = false;
    const startOnce = () => {
      if (started) return;
      started = true;
      audio.removeEventListener('seeked', startOnce);
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((error) => {
          onError?.(error);
        });
      }
    };

    audio.addEventListener('seeked', startOnce, { once: true });
    audio.currentTime = 0;
    window.setTimeout(startOnce, 50);
  };

  const unlockSimultaneousAudioPlayback = async () => {
    if (isSimultaneousAudioUnlockedRef.current) {
      return;
    }

    const audioElement = simultaneousModeAudioRef.current;
    if (!audioElement) {
      return;
    }

    let unlocked = false;
    try {
      audioElement.muted = true;
      if (!audioElement.src) {
        audioElement.src = '/interpreter-start.mp3';
      }
      await audioElement.play();
      unlocked = true;
    } catch (error) {
      console.warn('同時通訳オーディオの事前初期化エラー:', error);
    } finally {
      resetAudioElement(audioElement);
      audioElement.muted = false;
      if (unlocked) {
        isSimultaneousAudioUnlockedRef.current = true;
        console.log('同時通訳オーディオの事前初期化に成功');
      }
    }
  };

  const prepareAudioPlayback = async (
    audio: HTMLAudioElement | null,
    dataUrl: string,
    errorLabel: string,
    onEnded?: () => void,
    options?: { eager?: boolean }
  ) => {
    if (!audio) return;
    resetAudioElement(audio);
    
    // 音声出力デバイスを設定（Bluetooth優先）
    if (currentAudioOutputDevice) {
      await setAudioOutputDevice(currentAudioOutputDevice, audio);
    }
    
    let hasPlayed = false;
    const playNow = () => {
      if (hasPlayed) return;
      hasPlayed = true;
      playAudioFromStart(audio, (e) => {
        console.error(`${errorLabel}:`, e);
      });
    };

    if (options?.eager) {
      audio.oncanplay = playNow;
    } else {
      audio.oncanplaythrough = playNow;
    }
    
    audio.onerror = (event) => {
      if (audio.src === dataUrl) {
        console.error('音声ロードエラー:', event);
      }
    };
    
    audio.onended = () => {
      audio.onended = null;
      audio.oncanplay = null;
      audio.oncanplaythrough = null;
      audio.onerror = null;
      if (onEnded) {
        onEnded();
      }
    };
    
    audio.src = dataUrl;
    try {
      audio.load();
    } catch (e) {
      console.error('音声ロード失敗:', e);
    }
  };

  const playInterpreterSpeech = async (spokenText: string) => {
    if (!spokenText.trim()) return;
    try {
    const speechLanguage = interpreterDirection === 'yue-to-ja' ? 'japanese' : translationLanguage;
    const voiceKey = interpreterDirection === 'yue-to-ja'
      ? 'japanese-female'
      : getInterpreterVoiceKey(translationLanguage);
    const audioResponse = await fetch('/api/generate-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({ text: spokenText, language: speechLanguage, voiceKey, fast: true }),
    });

    if (!audioResponse.ok) {
      const errorText = await audioResponse.text();
      console.error('音声生成APIエラー:', audioResponse.status, errorText);
      return;
    }

    const audioElement = simultaneousModeAudioRef.current;
    if (!audioElement) return;

    const contentType = audioResponse.headers.get('content-type') || '';
    let src: string;
    if (contentType.includes('audio/')) {
      const blob = await audioResponse.blob();
      if (interpreterAudioUrlRef.current) {
        URL.revokeObjectURL(interpreterAudioUrlRef.current);
      }
      src = URL.createObjectURL(blob);
      interpreterAudioUrlRef.current = src;
    } else {
      const audioData = await audioResponse.json();
      if (!audioData.audioContent) return;
      src = `data:audio/mp3;base64,${audioData.audioContent}`;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const safety = window.setTimeout(finish, 15000);
      void prepareAudioPlayback(
        audioElement,
        src,
        '同時通訳音声再生エラー',
        () => {
          resetAudioElement(audioElement);
          if (interpreterAudioUrlRef.current) {
            URL.revokeObjectURL(interpreterAudioUrlRef.current);
            interpreterAudioUrlRef.current = null;
          }
          window.clearTimeout(safety);
          finish();
        },
        { eager: true }
      );
      audioElement.volume = 1.0;
    });
    } catch (err) {
      console.error('音声生成エラー:', err);
    }
  };

  const enqueueInterpreterSpeech = (spokenText: string) => {
    if (isMuted || !spokenText.trim()) return;
    interpreterSpeakQueueRef.current.push(spokenText);
    const drain = async () => {
      if (interpreterSpeakBusyRef.current) return;
      interpreterSpeakBusyRef.current = true;
      try {
        while (interpreterSpeakQueueRef.current.length > 0) {
          const next = interpreterSpeakQueueRef.current.shift();
          if (next) {
            await playInterpreterSpeech(next);
          }
        }
      } finally {
        interpreterSpeakBusyRef.current = false;
      }
    };
    void drain();
  };

  const playNormalModeAudio = async (
    audioBase64: string,
    {
      logPrefix,
      clearActiveOnEnd = true,
      onEnded,
    }: {
      logPrefix: string;
      clearActiveOnEnd?: boolean;
      onEnded?: () => void;
    }
  ) => {
    const audio = normalModeAudioRef.current;
    if (!audio || !audioBase64) {
      console.error(`${logPrefix}: audio要素または音声データが存在しません`, {
        hasAudioRef: !!audio,
        hasAudioBase64: !!audioBase64,
      });
      return;
    }

    resetAudioElement(audio);
    
    // 音声出力デバイスを設定（Bluetooth優先）
    if (currentAudioOutputDevice) {
      await setAudioOutputDevice(currentAudioOutputDevice, audio);
    }
    
    audio.playbackRate = 1.0;

    let useWebAudioAPI = false;
    if (normalModeAudioContextRef.current) {
      try {
        if (normalModeAudioContextRef.current.state === 'suspended') {
          try {
            await normalModeAudioContextRef.current.resume();
          } catch (error) {
            console.error(`${logPrefix}: AudioContext resumeエラー`, error);
          }
        }

        if (!normalModeAudioSourceNodeRef.current) {
          const source = normalModeAudioContextRef.current.createMediaElementSource(audio);
          normalModeAudioSourceNodeRef.current = source;

          const gainNode = normalModeAudioContextRef.current.createGain();
          gainNode.gain.value = normalModeAudioVolume;

          source.connect(gainNode);
          gainNode.connect(normalModeAudioContextRef.current.destination);

          normalModeAudioGainNodeRef.current = gainNode;
          useWebAudioAPI = true;
          console.log(`${logPrefix}: Web Audio API接続成功`);
        } else {
          if (normalModeAudioGainNodeRef.current) {
            normalModeAudioGainNodeRef.current.gain.value = normalModeAudioVolume;
          }
          useWebAudioAPI = true;
          console.log(`${logPrefix}: Web Audio API接続再利用`);
        }
      } catch (error) {
        console.error(`${logPrefix}: Web Audio API接続エラー`, error);
        useWebAudioAPI = false;
      }
    }

    if (!useWebAudioAPI) {
      audio.volume = normalModeAudioVolume;
      console.log(`${logPrefix}: HTMLAudioElementのvolumeを使用`, { volume: normalModeAudioVolume });
    } else {
      audio.volume = 1.0;
    }

    const dataUrl = `data:audio/mp3;base64,${audioBase64}`;
    
    // モバイル対応: canplaythroughを使用して、十分なデータが読み込まれてから再生
    // onloadeddataではなくcanplaythroughを使用することで、音声の頭切れを防ぐ
    let hasPlayed = false;
    
    audio.oncanplaythrough = () => {
      if (hasPlayed) return;
      hasPlayed = true;

      playAudioFromStart(audio, (e) => {
        console.error(`${logPrefix}: 音声再生失敗`, e);
      });
    };
    
    audio.onerror = (event) => {
      if (audio.src === dataUrl) {
        console.error(`${logPrefix}: 音声ロードエラー`, event);
      }
      audio.onended = null;
      audio.oncanplaythrough = null;
      audio.onerror = null;
      if (onEnded) {
        onEnded();
      }
    };
    
    audio.onended = () => {
      if (clearActiveOnEnd && !isLearningMode) {
        setActiveWordId(null);
      }
      audio.onended = null;
      audio.oncanplaythrough = null;
      audio.onerror = null;
      if (onEnded) {
        onEnded();
      }
    };
    
    audio.src = dataUrl;
    try {
      audio.load();
    } catch (error) {
      console.error(`${logPrefix}: 音声ロード失敗`, error);
    }
  };

    const handleSpeakCalculatorResult = useCallback(async () => {
    if (calculatorError || calculatorDisplay === 'Error' || calculatorDisplay === '') {
      return;
    }

      const language: 'cantonese' = 'cantonese';

    let numericForSpeech = '';
    let unitForSpeech = '';

      const primaryValueRaw = displayInfo.primaryValue?.replace(/[^\d.\-]/g, '');
      if (primaryValueRaw) {
        numericForSpeech = convertNumberToCantoneseReading(primaryValueRaw);
        console.log('🔊 数字変換（primaryValue）:', {
          input: primaryValueRaw,
          output: numericForSpeech
        });
    }

      if (displayInfo.primaryLabel) {
        unitForSpeech = displayInfo.primaryLabel;
      }

      if (!numericForSpeech) {
        const sanitizedCalculatorValue = calculatorDisplay.replace(/,/g, '');
        const fallbackNumeric = sanitizedCalculatorValue.replace(/[^\d.\-]/g, '') || '0';
        numericForSpeech = convertNumberToCantoneseReading(fallbackNumeric);
        console.log('🔊 数字変換（fallback）:', {
          input: fallbackNumeric,
          output: numericForSpeech
        });
      }

    if (!numericForSpeech) {
      return;
    }

    const speechText = unitForSpeech ? `${numericForSpeech} ${unitForSpeech}` : numericForSpeech;
    const deviceType = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? 'モバイル' : 'PC';
    console.log('🔊 音声生成リクエスト:', {
      speechText,
      numericForSpeech,
      unitForSpeech,
      calculatorDisplay,
      isMobile: /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    });
    
    // デバッグ用: モバイルで発音テキストを確認（一時的）
    if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && calculatorDisplay === '1') {
      const debugMsg = `[${deviceType}]\n入力: ${calculatorDisplay}\n変換: ${numericForSpeech}\n送信: ${speechText}`;
      console.log('🐛 デバッグ情報:', debugMsg);
      alert(debugMsg); // デバッグ用アラート表示
    }

    try {
      const response = await fetch('/api/generate-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: speechText, language }),
      });

      console.log('🔊 音声生成APIレスポンス:', {
        status: response.status,
        ok: response.ok
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ 音声生成APIエラー:', errorText);
        throw new Error(`音声生成に失敗しました: ${response.status}`);
      }

      const audioData = await response.json();
      console.log('🔊 音声データ受信:', {
        hasAudioContent: !!audioData?.audioContent,
        audioContentLength: audioData?.audioContent?.length || 0
      });
      
      if (audioData?.audioContent) {
        playNormalModeAudio(audioData.audioContent, { logPrefix: '数字ツール' });
        setCalculatorError(null);
      }
    } catch (error) {
      console.error('❌ 計算結果の読み上げエラー:', error);
      setCalculatorError('音声生成に失敗しました');
    }
  }, [activeConversionPanel, calculatorDisplay, calculatorError, displayInfo, playNormalModeAudio]);

  const closeSettingsPanel = useCallback(() => {
    setShowSettings(false);
    setShowPasswordChange(false);
    setPasswordError(null);
    setPasswordSuccess(false);
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  }, []);

  const openCategoryPicker = useCallback(() => {
    setShowCategoryPicker(true);
  }, []);

  const startEditingUsername = useCallback(() => {
    setIsEditingUsername(true);
    setNewUsername(user?.user_metadata?.username || '');
    setUsernameError(null);
  }, [user]);

  const cancelUsernameEdit = useCallback(() => {
    setIsEditingUsername(false);
    setUsernameError(null);
    setNewUsername('');
  }, []);

  const handleUsernameInputChange = useCallback((value: string) => {
    setNewUsername(value);
  }, []);

  const togglePasswordForm = useCallback(() => {
    setShowPasswordChange(prev => !prev);
    setPasswordError(null);
    setPasswordSuccess(false);
  }, []);

  const cancelPasswordChange = useCallback(() => {
    setShowPasswordChange(false);
    setPasswordError(null);
    setPasswordSuccess(false);
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  }, []);

  const handlePasswordInputChange = useCallback((field: 'new' | 'confirm', value: string) => {
    if (field === 'new') {
      setNewPassword(value);
    } else {
      setConfirmPassword(value);
    }
  }, []);

  const toggleNewPasswordVisibility = useCallback(() => {
    setShowNewPassword(prev => !prev);
  }, []);

  const toggleConfirmPasswordVisibility = useCallback(() => {
    setShowConfirmPassword(prev => !prev);
  }, []);

  const closePricingModal = useCallback(() => {
    setShowPricingModal(false);
    setSelectedPlan(null);
    setIsDowngrade(false);
    setCouponCode(''); // クーポンコードをリセット
  }, []);

  const handleCurrencyChange = useCallback((currency: 'JPY' | 'HKD') => {
    setSelectedCurrency(currency.toLowerCase() as 'jpy' | 'hkd');
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      closeSettingsPanel();
      setShowAccountMenu(false);
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('ログアウトエラー:', error);
        alert('ログアウトに失敗しました: ' + error.message);
      } else {
        console.log('ログアウト成功');
        router.refresh();
        router.push('/login');
      }
    } catch (err) {
      console.error('ログアウト例外:', err);
      alert('ログアウトに失敗しました');
    }
  }, [closeSettingsPanel, router, supabase, setShowAccountMenu]);
  
  // タイムスタンプ生成関数（-12:40 39s形式）
  const getTimestamp = (): string => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `-${hours}:${minutes} ${seconds}s`;
  };

  // 音声の初期化（Web Audio APIで100%音量）
  useEffect(() => {
    if (typeof window !== 'undefined') {
      // AudioContextを作成（ボタンクリック音用）
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // ノーマルモード用の独立したAudioContextを作成（同時通訳モードと分離）
      normalModeAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // MP3ファイルを読み込み
      fetch('/button-click.mp3')
        .then(response => response.arrayBuffer())
        .then(arrayBuffer => audioContextRef.current!.decodeAudioData(arrayBuffer))
        .then(audioBuffer => {
          audioBufferRef.current = audioBuffer;
        })
        .catch(e => console.log('Audio loading failed:', e));
      
      // localStorageからクリック音の設定を読み込み
      const savedClickSound = localStorage.getItem('clickSoundEnabled');
      if (savedClickSound !== null) {
        setIsClickSoundEnabled(savedClickSound === 'true');
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const unlockAudioContexts = () => {
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume().catch((error) => {
          console.error('クリック音AudioContext自動再開エラー:', error);
        });
      }
      if (normalModeAudioContextRef.current && normalModeAudioContextRef.current.state === 'suspended') {
        normalModeAudioContextRef.current.resume().catch((error) => {
          console.error('ノーマルモードAudioContext自動再開エラー:', error);
        });
      }
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'touchstart', 'mousedown', 'keydown'];
    events.forEach((event) => {
      window.addEventListener(event, unlockAudioContexts, { passive: true });
    });

    return () => {
      events.forEach((event) => {
        window.removeEventListener(event, unlockAudioContexts);
      });
    };
  }, []);
  // 音声認識の初期化（Web Speech API）
  useEffect(() => {
    if (typeof window !== 'undefined') {
      // 音声認識APIが利用可能かチェック
      const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
      
      if (SpeechRecognition) {
        // 既に初期化されている場合はスキップ
        if (recognitionRef.current) {
          return;
        }
        
        try {
          recognitionRef.current = new SpeechRecognition();
          recognitionRef.current.lang = getInterpreterAsrLang(interpreterDirectionRef.current);
          recognitionRef.current.continuous = true;
          recognitionRef.current.interimResults = true;

          recognitionRef.current.onresult = (event: any) => {
            let interim = '';
            let newFinal = '';
            
            // resultIndexから新しい結果のみを処理
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const transcript = normalizeInterpreterTranscript(
                event.results[i][0].transcript,
                interpreterDirectionRef.current
              );
              if (event.results[i].isFinal) {
                newFinal += transcript;
              } else {
                interim = transcript;
              }
            }
            applyInterpreterRecognitionRef.current(newFinal, interim);
          };

          recognitionRef.current.onerror = (event: any) => {
            // abortedエラーは無視（意図的な停止の場合）
            if (event.error !== 'aborted') {
              console.error('音声認識エラー:', event.error);
              setIsRecording(false);
            }
          };

          recognitionRef.current.onend = () => {
            // 長押し方式なので、onendで自動再開しない
            console.log('音声認識終了');
          };
          
          console.log('音声認識を初期化しました');
        } catch (e) {
          console.error('音声認識初期化エラー:', e);
        }
      } else {
        console.warn('音声認識APIが利用できません');
      }
    }
  }, []); // 依存配列を空にして、一度だけ初期化

  // 翻訳済みテキストを追跡するためのref
  const translatedTextSetRef = useRef<Set<string>>(new Set());
  const translatedInterimSetRef = useRef<Set<string>>(new Set());

  const applyInterpreterTranslation = (
    source: string,
    translated: string,
    { allowPrefix = true }: { allowPrefix?: boolean } = {}
  ) => {
    const spoken = source.trim();
    const output = correctInterpreterTranslation(
      spoken,
      translated,
      interpreterDirection,
      translationLanguage
    );
    if (!spoken || !output) return false;
    const currentFull = recognizedFinalTextRef.current.trim();
    const shownSource = displayedTranslateSourceRef.current.trim();
    const isPrefixOfShown = shownSource.length > spoken.length && shownSource.startsWith(spoken);
    const isPrefixOfCurrent = currentFull.length > spoken.length && currentFull.startsWith(spoken);
    if (isPrefixOfShown || (!allowPrefix && isPrefixOfCurrent && spoken !== currentFull)) {
      return false;
    }
    displayedTranslateSourceRef.current = spoken;
    setTranslatedText(output);
    setTranslatedTextLines((prev) => {
      if (prev.length === 1 && prev[0].text === output) return prev;
      return [{ text: output, timestamp: prev[0]?.timestamp || getTimestamp() }];
    });
    return true;
  };

  // 翻訳APIの呼び出し（最速同時通訳対応、リアルタイム翻訳）
  useEffect(() => {
    if (!isHiddenMode) {
      setTranslatedText('');
      translatedTextSetRef.current.clear();
      translatedInterimSetRef.current.clear();
      spokenInterpreterSourcesRef.current.clear();
      interpreterSpeakQueueRef.current = [];
      return;
    }

    const latestSpoken = normalizeInterpreterTranscript(
      recognizedTextLines[0]?.text || recognizedText || '',
      interpreterDirection
    ).trim();
    const lockedTranslation = correctInterpreterTranslation(
      latestSpoken,
      translatedText || 'pending',
      interpreterDirection,
      translationLanguage
    );
    if (
      latestSpoken &&
      lockedTranslation &&
      lockedTranslation !== (translatedText || '').trim() &&
      /我唔識講日文|我不会说日语/.test(lockedTranslation)
    ) {
      applyInterpreterTranslation(latestSpoken, lockedTranslation);
    }

    // recognizedTextLinesのすべての新しいテキストを翻訳
    // まだ翻訳されていないテキストのみを翻訳
    const textsToTranslate = recognizedTextLines
      .map(line => normalizeInterpreterTranscript(line.text, interpreterDirection).trim())
      .filter(text => text && !translatedTextSetRef.current.has(text));

    if (textsToTranslate.length === 0) {
      // interimテキストがあれば、それも翻訳対象に
      const interimTextToTranslate = normalizeInterpreterTranscript(interimText, interpreterDirection).trim();
      if (
        !interimTextToTranslate ||
        translatedTextSetRef.current.has(interimTextToTranslate) ||
        translatedInterimSetRef.current.has(interimTextToTranslate)
      ) {
        return;
      }
      
      // interimテキストの翻訳を処理
      const translateInterim = async () => {
        try {
          const response = await fetch('/api/translate', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Priority': 'high'
            },
            body: JSON.stringify({
              text: interimTextToTranslate,
              language: translationLanguage,
              direction: interpreterDirection,
            }),
            keepalive: true
          });

          if (response.ok) {
            const data = await response.json();
            const translated = data.translated || data.translatedText || '';
            if (translated && !translatedTextSetRef.current.has(interimTextToTranslate)) {
              translatedInterimSetRef.current.add(interimTextToTranslate);
              applyInterpreterTranslation(interimTextToTranslate, translated, { allowPrefix: false });

              if (
                !isMuted &&
                isInterpreterClauseReady(interimTextToTranslate)
              ) {
                const tail = unspokenInterpreterTail(
                  interimTextToTranslate,
                  spokenInterpreterSourcesRef.current
                );
                if (tail) {
                  spokenInterpreterSourcesRef.current.add(interimTextToTranslate);
                  enqueueInterpreterSpeech(translated);
                }
              }
            }
          }
        } catch (error: any) {
          console.error('翻訳エラー:', error);
        }
      };

      if (translateDebounceRef.current) {
        clearTimeout(translateDebounceRef.current);
      }
      translateDebounceRef.current = setTimeout(() => {
        void translateInterim();
      }, 700);
      return;
    }

    // 前回のデバウンスタイマーをキャンセル
    if (translateDebounceRef.current) {
      clearTimeout(translateDebounceRef.current);
    }

    // 前回の翻訳リクエストをキャンセル（AbortController使用）
    if (translateAbortControllerRef.current) {
      translateAbortControllerRef.current.abort();
    }

    // 新しいAbortControllerを作成
    translateAbortControllerRef.current = new AbortController();

    translateDebounceRef.current = setTimeout(async () => {
      // すべての新しいテキストを順番に翻訳
      for (const textToTranslate of textsToTranslate) {
        if (!textToTranslate || translatedTextSetRef.current.has(textToTranslate)) {
          continue;
        }

        try {
          // 高速翻訳リクエスト（AbortControllerでキャンセル可能）
          const abortController = translateAbortControllerRef.current;
          if (!abortController) {
            return;
          }

          const response = await fetch('/api/translate', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Priority': 'high'
            },
            body: JSON.stringify({
              text: textToTranslate,
              language: translationLanguage,
              direction: interpreterDirection,
            }),
            signal: abortController.signal,
            keepalive: true
          });

          if (response.ok) {
            const data = await response.json();
            const translated = data.translated || data.translatedText || '';
            if (translated) {
              translatedInterimSetRef.current.delete(textToTranslate);
              // 翻訳済みとしてマーク
              translatedTextSetRef.current.add(textToTranslate);
              applyInterpreterTranslation(textToTranslate, translated);
              
              if (!isMuted && translated) {
                const tail = unspokenInterpreterTail(
                  textToTranslate,
                  spokenInterpreterSourcesRef.current
                );
                if (tail === textToTranslate) {
                  spokenInterpreterSourcesRef.current.add(textToTranslate);
                  enqueueInterpreterSpeech(translated);
                } else if (tail) {
                  spokenInterpreterSourcesRef.current.add(textToTranslate);
                  try {
                    const tailResponse = await fetch('/api/translate', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Priority: 'high',
                      },
                      body: JSON.stringify({
                        text: tail,
                        language: translationLanguage,
                        direction: interpreterDirection,
                      }),
                      signal: abortController.signal,
                      keepalive: true,
                    });
                    if (tailResponse.ok) {
                      const tailData = await tailResponse.json();
                      const tailTranslated = tailData.translated || tailData.translatedText || '';
                      if (tailTranslated) {
                        enqueueInterpreterSpeech(tailTranslated);
                      }
                    }
                  } catch (tailError: any) {
                    if (tailError?.name !== 'AbortError') {
                      enqueueInterpreterSpeech(translated);
                    }
                  }
                }
              }
            }
          } else {
            console.error('翻訳APIエラー:', response.status);
          }
        } catch (error: any) {
          // AbortErrorは無視（キャンセルされた場合は正常）
          if (error.name !== 'AbortError') {
            console.error('翻訳エラー:', error);
          }
        }
      }
      
      translateAbortControllerRef.current = null;
    }, 700);

    return () => {
      if (translateDebounceRef.current) {
        clearTimeout(translateDebounceRef.current);
      }
      if (translateAbortControllerRef.current) {
        translateAbortControllerRef.current.abort();
      }
    };
  }, [recognizedTextLines, recognizedText, translatedText, interimText, isHiddenMode, isMuted, translationLanguage, interpreterDirection, interpreterCantoneseVoice, interpreterMandarinVoice, getInterpreterVoiceKey]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ source?: string; translation?: string }>).detail || {};
      const ts = getTimestamp();
      setRecognizedTextLines((prevSpoken) => {
        const spoken = prevSpoken[0]?.text || '';
        setTranslatedTextLines((prevTranslated) => {
          const translated = prevTranslated[0]?.text || '';
          if (spoken || translated) {
            setInterpreterHistory((prev) => {
              if (prev[0]?.source === spoken && prev[0]?.translation === translated) return prev;
              return [{ id: `${ts}-${spoken.slice(0, 12)}`, source: spoken, translation: translated }, ...prev].slice(0, 40);
            });
          }
          return detail.translation ? [{ text: detail.translation, timestamp: ts }] : [];
        });
        return detail.source ? [{ text: detail.source, timestamp: ts }] : [];
      });
      if (detail.source) setRecognizedText(detail.source);
      if (detail.translation) setTranslatedText(detail.translation);
    };
    window.addEventListener('slang-interpreter-turn', handler);
    return () => window.removeEventListener('slang-interpreter-turn', handler);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('demo') !== 'stack') return;
    setIsHiddenMode(true);
    const timer = window.setTimeout(() => {
      const ts = getTimestamp();
      setInterpreterHistory([
        { id: `${ts}-1`, source: '広東語が分かりますか', translation: '你識唔識講廣東話？' },
        { id: `${ts}-2`, source: '私は日本語を話せません', translation: '我唔識講日文。' },
      ]);
      setRecognizedText('この付近に食堂はありますか');
      setRecognizedTextLines([{ text: 'この付近に食堂はありますか', timestamp: ts }]);
      setTranslatedText('呢附近有冇有食堂？');
      setTranslatedTextLines([{ text: '呢附近有冇有食堂？', timestamp: ts }]);
    }, 250);
    return () => window.clearTimeout(timer);
  }, []);

const safelyResetRecognitionInstance = (reason: string = 'reset') => {
  if (!recognitionRef.current) {
    return;
  }

  const recognitionInstance = recognitionRef.current;

  try {
    recognitionInstance.onresult = null;
    recognitionInstance.onend = null;
    recognitionInstance.onerror = null;
  } catch (handlerError) {
    console.error('音声認識ハンドラー解除エラー:', handlerError);
  }

  try {
    recognitionInstance.stop();
    console.log(`音声認識停止成功 (${reason})`);
  } catch (stopError: any) {
    if (!(stopError?.message && stopError.message.includes('not started'))) {
      console.error(`音声認識停止エラー (${reason}):`, stopError);
    } else {
      console.log('音声認識は既に停止されています');
    }
  }

  try {
    if (typeof recognitionInstance.abort === 'function') {
      recognitionInstance.abort();
      console.log(`音声認識をabortしました (${reason})`);
    }
  } catch (abortError) {
    console.error(`音声認識abortエラー (${reason}):`, abortError);
  }

  setTimeout(() => {
    if (recognitionRef.current === recognitionInstance) {
      recognitionRef.current = null;
      console.log(`音声認識インスタンスを破棄しました (${reason})`);
    }
  }, 250);
};

const resetInterpreterSession = ({
  resetLanguage = false,
  resetButtons = false,
  clearTitle = false,
  resetTranslationArea = false,
  resetMute = false,
  clearHelpPopups = false,
  reason = 'session-reset',
}: {
  resetLanguage?: boolean;
  resetButtons?: boolean;
  clearTitle?: boolean;
  resetTranslationArea?: boolean;
  resetMute?: boolean;
  clearHelpPopups?: boolean;
  reason?: string;
} = {}) => {
    setIsRecording(false);
    setRecognizedText('');
    setFinalText('');
    setInterimText('');
    setTranslatedText('');
    setRecognizedTextLines([]);
    setTranslatedTextLines([]);
    setInterpreterHistory([]);
    lastTranslatedTextRef.current = '';
    lastProcessedFinalTextRef.current = '';
    translatedTextSetRef.current.clear();
  translatedInterimSetRef.current.clear();
  recognizedFinalTextRef.current = '';
  displayedTranslateSourceRef.current = '';

  if (clearTitle) {
    setShowTitle(false);
  }

  // 同時通訳モードの音声を停止・クリア
  resetAudioElement(simultaneousModeAudioRef.current);
  resetAudioElement(normalModeAudioRef.current);
  if (normalModeAudioSourceNodeRef.current) {
    normalModeAudioSourceNodeRef.current.disconnect();
    normalModeAudioSourceNodeRef.current = null;
  }
  if (normalModeAudioGainNodeRef.current) {
    normalModeAudioGainNodeRef.current.disconnect();
    normalModeAudioGainNodeRef.current = null;
  }

  if (resetButtons) {
    setShowButtons(false);
    setButtonsAnimated(false);
  }

  if (resetMute) {
    setIsMuted(false);
  }

  if (clearHelpPopups) {
    setShowHelpPopups(false);
  }

  if (resetTranslationArea) {
    setIsTranslationAreaRotated(true);
    translationAreaClickCountRef.current = 0;
    setIsTranslationAreaRotating(false);
    translationAreaRotationDirectionRef.current = 'forward';
    if (translationAreaClickTimeoutRef.current) {
      clearTimeout(translationAreaClickTimeoutRef.current);
      translationAreaClickTimeoutRef.current = null;
    }
  }

    if (translateDebounceRef.current) {
      clearTimeout(translateDebounceRef.current);
      translateDebounceRef.current = null;
    }
    if (translateAbortControllerRef.current) {
      translateAbortControllerRef.current.abort();
      translateAbortControllerRef.current = null;
    }
    
    if (titleAudioRef.current) {
      titleAudioRef.current.pause();
      titleAudioRef.current.currentTime = 0;
    }

  safelyResetRecognitionInstance(reason);

  if (resetLanguage) {
    setTranslationLanguage('cantonese');
    interpreterDirectionRef.current = 'ja-to-target';
    setInterpreterDirection('ja-to-target');
    titleClickCountRef.current = 0;
    setIsButtonRotating(false);
    if (titleClickTimeoutRef.current) {
      clearTimeout(titleClickTimeoutRef.current);
      titleClickTimeoutRef.current = null;
    }
  }
};

// 隠しモード終了処理
const exitHiddenMode = () => {
  setIsHiddenMode(false);
  isSimultaneousAudioUnlockedRef.current = false;
  resetInterpreterSession({
    resetLanguage: true,
    resetButtons: true,
    clearTitle: true,
    resetTranslationArea: true,
    resetMute: true,
    clearHelpPopups: true,
    reason: 'exit-hidden-mode',
  });
};
const enterHiddenMode = () => {
  isPlayingSoundRef.current = false;
  setIsHiddenMode(true);
  isSimultaneousAudioUnlockedRef.current = false;
  clickCountRef.current = 0;
  if (clickTimerRef.current) {
    clearTimeout(clickTimerRef.current);
  }
};
const handleInterpreterLanguageChange = (newLanguage: 'cantonese' | 'mandarin') => {
  if (translationLanguage === newLanguage) {
    return;
  }

  console.log(`通訳モードの言語を切り替えます: ${translationLanguage} -> ${newLanguage}`);

  resetInterpreterSession({
    resetLanguage: false,
    resetButtons: false,
    clearTitle: false,
    resetTranslationArea: true,
    resetMute: false,
    clearHelpPopups: false,
    reason: `language-change:${newLanguage}`,
  });

  interpreterDirectionRef.current = 'ja-to-target';
  setInterpreterDirection('ja-to-target');
  setTranslationLanguage(newLanguage);

  setShowTitle(false);
  setTimeout(() => {
    setShowTitle(true);
    if (titleAudioRef.current && !isRecording) {
      titleAudioRef.current.currentTime = 0;
      titleAudioRef.current.play().catch((e) => {
        console.error('タイトル音声再生エラー:', e);
      });
    }
  }, 50);

  if (showButtons) {
    setButtonsAnimated(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setButtonsAnimated(true);
      });
    });
    }
  };

  const applyInterpreterDirection = (nextDirection: InterpreterDirection) => {
    if (interpreterDirection === nextDirection) {
      return;
    }

    resetInterpreterSession({
      resetLanguage: false,
      resetButtons: false,
      clearTitle: false,
      resetTranslationArea: true,
      resetMute: false,
      clearHelpPopups: false,
      reason: `direction-change:${nextDirection}`,
    });

    interpreterDirectionRef.current = nextDirection;
    setInterpreterDirection(nextDirection);
    if (nextDirection === 'yue-to-ja') {
      setTranslationLanguage('cantonese');
    }

    setIsButtonRotating(true);
    setShowTitle(false);
    setTimeout(() => {
      setShowTitle(true);
      if (titleAudioRef.current && !isRecording) {
        titleAudioRef.current.currentTime = 0;
        titleAudioRef.current.play().catch((e) => {
          console.error('タイトル音声再生エラー:', e);
        });
      }
    }, 50);

    if (showButtons) {
      setButtonsAnimated(false);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setButtonsAnimated(true);
        });
      });
    }

    setTimeout(() => {
      setIsButtonRotating(false);
    }, 600);
  };

  const handleInterpreterDirectionToggle = () => {
    applyInterpreterDirection(
      interpreterDirection === 'yue-to-ja' ? 'ja-to-target' : 'yue-to-ja'
    );
  };

  // ESCキーで隠しモード終了
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isHiddenMode) {
        exitHiddenMode();
      }
    };

    if (isHiddenMode) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isHiddenMode]);

  // 隠しモード起動後、全てのUI要素が表示された後にタイトルを表示
  useEffect(() => {
    if (isHiddenMode) {
      // ノーマルモードの音声を停止（通訳モードに入る時に確実に停止）
      resetAudioElement(normalModeAudioRef.current);
      // Web Audio API接続もクリア
      if (normalModeAudioSourceNodeRef.current) {
        normalModeAudioSourceNodeRef.current.disconnect();
        normalModeAudioSourceNodeRef.current = null;
      }
      if (normalModeAudioGainNodeRef.current) {
        normalModeAudioGainNodeRef.current.disconnect();
        normalModeAudioGainNodeRef.current = null;
      }
      
      // 最後のアニメーション（日本語エリア: 0.8s）が完了してから、少し待ってタイトルを表示
      const timer = setTimeout(() => {
        setShowTitle(true);
        
        // タイトル表示と同時に音声を再生
        if (titleAudioRef.current) {
          titleAudioRef.current.currentTime = 0;
          titleAudioRef.current.play().catch((e) => {
            console.error('タイトル音声再生エラー:', e);
          });
        }
        
        // タイトル表示後にボタンを表示（最初は小さい）
        setShowButtons(true);
        // 少し遅延させてアニメーション開始
        setTimeout(() => {
          setButtonsAnimated(true);
        }, 100);
      }, 1000); // 0.8s + 0.2s の余裕

      return () => clearTimeout(timer);
    } else {
      setShowTitle(false);
      if (titleAudioRef.current) {
        titleAudioRef.current.pause();
        titleAudioRef.current.currentTime = 0;
      }
    }
  }, [isHiddenMode]);

  // タイトルクリックハンドラー（3回クリックで言語切り替え）
  const handleTitleClick = () => {
    if (!isHiddenMode || !showTitle) {
      return;
    }
    
    titleClickCountRef.current += 1;
    
    // 既存のタイマーをクリア
    if (titleClickTimeoutRef.current) {
      clearTimeout(titleClickTimeoutRef.current);
    }
    
    // 3秒以内に3回クリックされたら言語切り替え
    if (titleClickCountRef.current >= 3) {
      // ボタン回転アニメーション開始
      setIsButtonRotating(true);

      const newLanguage = translationLanguage === 'cantonese' ? 'mandarin' : 'cantonese';
      handleInterpreterLanguageChange(newLanguage);

      // 回転アニメーション終了後にstateをリセット
      setTimeout(() => {
        setIsButtonRotating(false);
      }, 600); // アニメーション時間（0.6秒）
      
      // カウントをリセット
      titleClickCountRef.current = 0;
    } else {
      // 3秒後にカウントをリセット
      titleClickTimeoutRef.current = setTimeout(() => {
        titleClickCountRef.current = 0;
        titleClickTimeoutRef.current = null;
      }, 3000);
    }
  };

  // 広東語エリアクリックハンドラー（3回クリックで回転切り替え）
  const handleTranslationAreaClick = () => {
    if (!isHiddenMode) {
      return;
    }
    
    translationAreaClickCountRef.current += 1;
    
    // 既存のタイマーをクリア
    if (translationAreaClickTimeoutRef.current) {
      clearTimeout(translationAreaClickTimeoutRef.current);
    }
    
    // 3秒以内に3回クリックされたら回転切り替え
    if (translationAreaClickCountRef.current >= 3) {
      // 現在の回転状態を保存（アニメーション方向を決定するため）
      const currentRotated = isTranslationAreaRotated;
      
      // アニメーション方向を決定（180度→0度: forward, 0度→180度: reverse）
      translationAreaRotationDirectionRef.current = currentRotated ? 'forward' : 'reverse';
      
      // 回転アニメーション開始
      setIsTranslationAreaRotating(true);
      
      // 回転状態を切り替え
      setIsTranslationAreaRotated(!currentRotated);
      
      // 回転アニメーション終了後にstateをリセット
      setTimeout(() => {
        setIsTranslationAreaRotating(false);
      }, 600); // アニメーション時間（0.6秒）
      
      // カウントをリセット
      translationAreaClickCountRef.current = 0;
    } else {
      // 3秒後にカウントをリセット
      translationAreaClickTimeoutRef.current = setTimeout(() => {
        translationAreaClickCountRef.current = 0;
        translationAreaClickTimeoutRef.current = null;
      }, 3000);
    }
  };

  // 手のボタンのハンドラー
  const handleHandButtonClick = () => {
    if (!isHiddenMode) {
      return;
    }
    
    void unlockSimultaneousAudioPlayback();
    
    // モバイルでヘルプを消す
    if (isMobile) {
      setShowHelpPopups(false);
    }
    
    const handPhrase = interpreterDirection === 'yue-to-ja'
      ? '広東語がわからないので、翻訳機を使って話します。'
      : translationLanguage === 'cantonese' 
      ? '我唔識講廣東話，所以我需要用翻譯機同你溝通'
      : '我不会讲中文，所以我需要使用翻译机跟你沟通。';
    
    // 広東語表示エリアに表示
    const newLine: TextLine = {
      text: handPhrase,
      timestamp: getTimestamp()
    };
    setTranslatedTextLines([{ text: handPhrase, timestamp: newLine.timestamp }]);
    setTranslatedText(handPhrase);
    
    enqueueInterpreterSpeech(handPhrase);
  };
  
  // 消音ボタンのハンドラー
  const handleMuteButtonClick = () => {
    // モバイルでヘルプを消す
    if (isMobile) {
      setShowHelpPopups(false);
    }
    setIsMuted(prev => !prev);
  };

  const commitCurrentInterpreterTurn = (spokenRaw?: string, translatedRaw?: string) => {
    const spoken = (spokenRaw ?? recognizedText ?? recognizedTextLines[0]?.text ?? '').trim();
    const rawTranslation = (translatedRaw ?? translatedText ?? translatedTextLines[0]?.text ?? '').trim();
    const sourceMatches = !spoken || displayedTranslateSourceRef.current.trim() === spoken || displayedTranslateSourceRef.current.startsWith(spoken) || spoken.startsWith(displayedTranslateSourceRef.current.trim());
    const matchedTranslation = sourceMatches
      ? correctInterpreterTranslation(spoken, rawTranslation, interpreterDirection, translationLanguage)
      : '';
    if (!spoken && !matchedTranslation) return;
    setInterpreterHistory((prev) =>
      collapseInterpreterTurns([
        { id: `${Date.now()}-${spoken.slice(0, 12)}`, source: spoken, translation: matchedTranslation },
        ...prev,
      ]).slice(0, 40)
    );
  };

  const replaceCurrentRecognizedLine = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setRecognizedText(trimmed);
    setRecognizedTextLines([{ text: trimmed, timestamp: getTimestamp() }]);
  };

  const applyInterpreterRecognition = (finalChunk: string, interimChunk: string) => {
    const incomingFinal = finalChunk.trim();
    const incomingInterim = interimChunk.trim();
    if (incomingFinal) {
      if (incomingFinal === lastProcessedFinalTextRef.current) {
        setInterimText('');
        return;
      }
      lastProcessedFinalTextRef.current = incomingFinal;
      recognizedFinalTextRef.current = mergeInterpreterTranscript(
        recognizedFinalTextRef.current,
        incomingFinal
      );
      setFinalText(recognizedFinalTextRef.current);
      replaceCurrentRecognizedLine(recognizedFinalTextRef.current);
      setInterimText('');
      return;
    }
    if (incomingInterim) {
      setInterimText(incomingInterim);
      replaceCurrentRecognizedLine(
        mergeInterpreterTranscript(recognizedFinalTextRef.current, incomingInterim)
      );
    }
  };
  applyInterpreterRecognitionRef.current = applyInterpreterRecognition;

  const replaceCurrentTranslatedLine = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setTranslatedText(trimmed);
    setTranslatedTextLines((prev) => {
      if (prev.length === 1 && prev[0].text === trimmed) return prev;
      return [{ text: trimmed, timestamp: prev[0]?.timestamp || getTimestamp() }];
    });
  };

  // マイクボタンのハンドラー（長押し方式）
  const handleMicPress = async () => {
    if (!isHiddenMode) {
      console.log('隠しモードではないため、マイク機能は無効です');
      return;
    }
    
    // 通訳利用可能回数をチェック。残量表示と同じ条件で止める
    if ((membershipType === 'free' || !user) && interpreterUsageCount >= interpreterUsageLimit) {
      alert(`無料プランの通訳利用回数（${interpreterUsageLimit}回）に達しました。\n引き続きご利用の場合はプランをアップグレードしてください。`);
      setShowPricingModal(true);
      return;
    }
    
    void unlockSimultaneousAudioPlayback();
    
    // モバイルでヘルプを消す
    if (isMobile) {
      setShowHelpPopups(false);
    }
    
    // 既に録音中の場合は何もしない
    if (isRecording) {
      console.log('既に録音中です');
      return;
    }

    commitCurrentInterpreterTurn();
    setRecognizedText('');
    setRecognizedTextLines([]);
    setTranslatedText('');
    setTranslatedTextLines([]);
    setFinalText('');
    setInterimText('');
    recognizedFinalTextRef.current = '';
    lastProcessedFinalTextRef.current = '';
    displayedTranslateSourceRef.current = '';
    
    // 音声認識が初期化されていない場合は再初期化
    if (!recognitionRef.current) {
      console.log('音声認識を再初期化します');
      if (typeof window !== 'undefined' && 'webkitSpeechRecognition' in window) {
        const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
        if (SpeechRecognition) {
          recognitionRef.current = new SpeechRecognition();
          recognitionRef.current.lang = getInterpreterAsrLang(interpreterDirectionRef.current);
          recognitionRef.current.continuous = true;
          recognitionRef.current.interimResults = true;

              recognitionRef.current.onresult = (event: any) => {
                let interimTranscript = '';
                let finalTranscript = '';
                
                // 全ての結果を処理（resultIndexから最後まで）
                for (let i = event.resultIndex; i < event.results.length; i++) {
                  const transcript = normalizeInterpreterTranscript(
                event.results[i][0].transcript,
                interpreterDirectionRef.current
              );
                  if (event.results[i].isFinal) {
                    finalTranscript += (finalTranscript ? ' ' : '') + transcript;
                  } else {
                    interimTranscript = transcript;
                  }
                }
                applyInterpreterRecognitionRef.current(finalTranscript, interimTranscript);
              };

          recognitionRef.current.onerror = (event: any) => {
            if (event.error !== 'aborted') {
              console.error('音声認識エラー:', event.error);
              setIsRecording(false);
            }
          };

          recognitionRef.current.onend = () => {
            // 長押し方式なので、onendで自動再開しない
            // ユーザーがボタンを離したら停止する
            console.log('音声認識終了（ボタン離された）');
          };
        }
      }
    }
    
    console.log('音声認識を開始します（長押し）');
    setIsRecording(true);
    
    // 少し待ってから開始（状態更新を確実にするため）
    setTimeout(() => {
      // recognitionRef.currentを直接チェック（isRecordingの状態に依存しない）
      if (recognitionRef.current) {
        try {
          recognitionRef.current.lang = getInterpreterAsrLang(interpreterDirectionRef.current);
          recognitionRef.current.start();
          console.log('音声認識開始成功');
        } catch (e: any) {
          console.error('音声認識開始エラー:', e);
          // エラーメッセージを確認
          if (e.message && e.message.includes('already')) {
            console.log('音声認識は既に開始されています');
          } else {
            console.error('音声認識開始に失敗:', e.message || e);
            setIsRecording(false);
          }
        }
      } else {
        console.error('音声認識が初期化できませんでした - recognitionRef.current:', recognitionRef.current);
        setIsRecording(false);
        // 再初期化を試みる
        if (typeof window !== 'undefined' && 'webkitSpeechRecognition' in window) {
          const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
          if (SpeechRecognition) {
            try {
              recognitionRef.current = new SpeechRecognition();
              recognitionRef.current.lang = getInterpreterAsrLang(interpreterDirectionRef.current);
              recognitionRef.current.continuous = true;
              recognitionRef.current.interimResults = true;
              
              recognitionRef.current.onresult = (event: any) => {
                let interim = '';
                let newFinal = '';
                
                // resultIndexから新しい結果のみを処理（重複を防ぐ）
                for (let i = event.resultIndex; i < event.results.length; i++) {
                  const transcript = normalizeInterpreterTranscript(
                event.results[i][0].transcript,
                interpreterDirectionRef.current
              );
                  if (event.results[i].isFinal) {
                    newFinal += transcript;
                  } else {
                    interim = transcript;
                  }
                }
                applyInterpreterRecognitionRef.current(newFinal, interim);
              };
              
              recognitionRef.current.onerror = (event: any) => {
                if (event.error !== 'aborted') {
                  console.error('音声認識エラー:', event.error);
                  setIsRecording(false);
                }
              };
              
              recognitionRef.current.onend = () => {
                console.log('音声認識終了');
              };
              
              // 再初期化後、再度開始を試みる
              setTimeout(() => {
                if (recognitionRef.current) {
                  try {
                    recognitionRef.current.start();
                    console.log('音声認識再初期化後に開始成功');
                  } catch (e: any) {
                    console.error('再初期化後の音声認識開始エラー:', e);
                    setIsRecording(false);
                  }
                }
              }, 100);
            } catch (e) {
              console.error('音声認識再初期化エラー:', e);
              setIsRecording(false);
            }
          }
        }
      }
    }, 200);
  };

  const handleMicRelease = async () => {
    if (!isHiddenMode) {
      console.log('隠しモードではないため、マイク機能は無効です');
      return;
    }
    
    // 録音中でない場合は何もしない
    if (!isRecording) {
      console.log('録音中ではないため、停止処理をスキップします');
      return;
    }
    
    console.log('音声認識を停止します（ボタン離された）');
    setIsRecording(false);
    
    // 通訳使用回数を記録（バックグラウンドで非同期実行 - レイテンシーに影響しない）
    if (user && (membershipType !== 'free' || interpreterUsageCount < interpreterUsageLimit)) {
      // カウントを即座に更新（UIの応答性を優先）
      setInterpreterUsageCount(prev => prev + 1);
      
      // API呼び出しはバックグラウンドで実行（awaitなし）
      fetch('/api/interpreter/track-usage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: translationLanguage }),
      }).then((response) => {
        if (!response.ok) {
          setInterpreterUsageCount(prev => Math.max(0, prev - 1));
        }
      }).catch(err => {
        console.error('通訳使用記録エラー:', err);
        // エラー時はカウントをロールバック
        setInterpreterUsageCount(prev => Math.max(0, prev - 1));
      });
    }
    
    if (interimText.trim()) {
      const next = mergeInterpreterTranscript(recognizedFinalTextRef.current, interimText);
      recognizedFinalTextRef.current = next;
      replaceCurrentRecognizedLine(next);
      setInterimText('');
    }

    const finalSpoken = recognizedFinalTextRef.current.trim();
    if (finalSpoken) {
      const language = translationLanguage;
      const direction = interpreterDirection;
      void fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Priority: 'high' },
        body: JSON.stringify({ text: finalSpoken, language, direction }),
        keepalive: true,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          const translated = correctInterpreterTranslation(
            finalSpoken,
            data?.translated || data?.translatedText || '',
            direction,
            language
          );
          if (!translated) return;
          const currentSpoken = recognizedFinalTextRef.current.trim();
          if (!currentSpoken || currentSpoken === finalSpoken) {
            displayedTranslateSourceRef.current = finalSpoken;
            replaceCurrentTranslatedLine(translated);
          }
          setInterpreterHistory((prev) =>
            collapseInterpreterTurns(
              prev.map((turn) =>
                turn.source === finalSpoken || finalSpoken.startsWith(turn.source) || turn.source.startsWith(finalSpoken)
                  ? { ...turn, source: finalSpoken, translation: translated }
                  : turn
              )
            )
          );
        })
        .catch((error) => {
          if (error?.name !== 'AbortError') {
            console.error('最終翻訳エラー:', error);
          }
        });
    }
    
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
        console.log('音声認識停止成功');
      } catch (e: any) {
        // 停止エラーは無視（既に停止されている場合）
        if (e.message && !e.message.includes('not started')) {
          console.error('音声認識停止エラー:', e);
        } else {
          console.log('音声認識は既に停止されています');
        }
      }
    }
    
    safelyResetRecognitionInstance('mic-release');
  };

  // クリック音のオン/オフを切り替える
  const toggleClickSound = () => {
    const newValue = !isClickSoundEnabled;
    setIsClickSoundEnabled(newValue);
    if (typeof window !== 'undefined') {
      localStorage.setItem('clickSoundEnabled', String(newValue));
    }
  };

  // 学習モードのオン/オフを切り替える
  const toggleLearningMode = () => {
    setIsLearningMode(!isLearningMode);
    // モードを切り替えたらアクティブな単語をクリア
    setActiveWordId(null);
  };

  const handleInterpreterVoiceChange = async (
    language: 'cantonese' | 'mandarin',
    voice: InterpreterVoiceOption
  ) => {
    if (!user) {
      alert('ログインが必要です。');
      return;
    }

    if (membershipType === 'free') {
      alert('通訳モードの音声切り替えはシルバー会員以上でご利用いただけます。');
      return;
    }

    const currentVoice = language === 'cantonese' ? interpreterCantoneseVoice : interpreterMandarinVoice;
    if (currentVoice === voice) {
      return;
    }

    const previousCantonese = interpreterCantoneseVoice;
    const previousMandarin = interpreterMandarinVoice;
    const nextCantonese = language === 'cantonese' ? voice : interpreterCantoneseVoice;
    const nextMandarin = language === 'mandarin' ? voice : interpreterMandarinVoice;

    const setSaving = language === 'cantonese' ? setIsSavingCantoneseVoice : setIsSavingMandarinVoice;
    setSaving(true);
    setInterpreterCantoneseVoice(nextCantonese);
    setInterpreterMandarinVoice(nextMandarin);

    try {
      const currentMetadata = user.user_metadata || {};
      const updatedMetadata = {
        ...currentMetadata,
        interpreter_cantonese_voice: nextCantonese,
        interpreter_mandarin_voice: nextMandarin,
      };

      const { data, error } = await supabase.auth.updateUser({
        data: updatedMetadata,
      });

      if (error) {
        throw error;
      }

      if (data?.user) {
        setUser(data.user);
      } else {
        setUser((prev: any) => {
          if (!prev) return prev;
          return {
            ...prev,
            user_metadata: {
              ...(prev.user_metadata || {}),
              interpreter_cantonese_voice: nextCantonese,
              interpreter_mandarin_voice: nextMandarin,
            },
          };
        });
      }

      console.log('✅ 通訳音声設定を保存:', { language, voice });
    } catch (error) {
      console.error('❌ 通訳音声設定保存エラー:', error);
      setInterpreterCantoneseVoice(previousCantonese);
      setInterpreterMandarinVoice(previousMandarin);
      alert('音声設定の保存に失敗しました。時間をおいて再度お試しください。');
    } finally {
      setSaving(false);
    }
  };
  // ユーザーの会員種別を取得と初期値設定
  useEffect(() => {
    const initializeUserMetadata = async () => {
      if (!user) return;

      // 会員種別の設定（有効期限チェック付き）
      if (user.user_metadata?.membership_type) {
        const membershipType = user.user_metadata.membership_type;
        const expiresAt = user.user_metadata?.subscription_expires_at;
        
        // サブスクリプション会員の場合、有効期限をチェック
        if (membershipType === 'subscription' && expiresAt) {
          const now = new Date();
          const expirationDate = new Date(expiresAt);
          
          if (now >= expirationDate) {
            // 有効期限切れ - ブロンズにダウングレード
            console.log('⚠️ サブスクリプション有効期限切れ。ブロンズにダウングレードします。', {
              expiresAt,
              now: now.toISOString()
            });
            setMembershipType('free');
            
            // サーバー側も更新（バックグラウンド実行）
            fetch('/api/stripe/manual-update-membership', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ plan: 'free' })
            }).catch(err => console.error('会員種別更新エラー:', err));
          } else {
            // 有効期限内 - 正しい会員タイプを設定
            console.log('✅ サブスクリプション有効期限内', {
              expiresAt,
              now: now.toISOString(),
              remainingDays: Math.floor((expirationDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
            });
            setMembershipType(membershipType);
          }
        } else {
          // ライフタイム会員またはブロンズ会員
          setMembershipType(membershipType);
        }
      } else {
        // 会員種別がない場合、デフォルト値を設定
        setMembershipType('free');
      }
      
      // 通訳利用回数の取得
      try {
        const quotaResponse = await fetch('/api/interpreter/check-quota', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        if (quotaResponse.ok) {
          const quotaData = await quotaResponse.json();
          setInterpreterUsageCount(quotaData.usageCount || 0);
          if (quotaData.limit > 0) {
            setInterpreterUsageLimit(quotaData.limit);
          }
        }
      } catch (err) {
        console.error('通訳利用回数取得エラー:', err);
      }
      
      // OCR利用回数の取得
      try {
        const ocrQuotaResponse = await fetch('/api/ocr/check-quota', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        if (ocrQuotaResponse.ok) {
          const ocrQuotaData = await ocrQuotaResponse.json();
          setOcrUsageCount(ocrQuotaData.usageCount || 0);
          if (ocrQuotaData.limit > 0) {
            setOcrUsageLimit(ocrQuotaData.limit);
          }
        }
      } catch (err) {
        console.error('OCR利用回数取得エラー:', err);
      }
      
      // デフォルトカテゴリーの設定（シルバー・ゴールド会員のみ保存可能）
      // ブロンズ会員の場合は常にデフォルト値を使用
      const currentMembershipType = user.user_metadata?.membership_type || 'free';
      if (currentMembershipType === 'free') {
        console.log('📋 ブロンズ会員のため、デフォルト値（pronunciation）を使用');
        setDefaultCategoryId('pronunciation');
      } else if (user.user_metadata?.default_category_id) {
        const savedCategoryId = user.user_metadata.default_category_id;
        console.log('📋 デフォルトカテゴリーを読み込み:', {
          default_category_id: savedCategoryId,
          membershipType: currentMembershipType,
          allMetadata: user.user_metadata
        });
        setDefaultCategoryId(savedCategoryId);
      } else {
        // デフォルトカテゴリーがない場合、デフォルト値（pronunciation）を設定
        console.log('📋 デフォルトカテゴリーが未設定、デフォルト値（pronunciation）を使用', {
          membershipType: currentMembershipType,
          allMetadata: user.user_metadata
        });
        setDefaultCategoryId('pronunciation');
      }

      // 通訳モード音声の設定
      const cantoneseVoiceMeta = user.user_metadata?.interpreter_cantonese_voice;
      if (cantoneseVoiceMeta === 'female' || cantoneseVoiceMeta === 'male') {
        setInterpreterCantoneseVoice(cantoneseVoiceMeta);
      } else {
        setInterpreterCantoneseVoice('female');
      }

      const mandarinVoiceMeta = user.user_metadata?.interpreter_mandarin_voice;
      if (mandarinVoiceMeta === 'female' || mandarinVoiceMeta === 'male') {
        setInterpreterMandarinVoice(mandarinVoiceMeta);
      } else {
        setInterpreterMandarinVoice('female');
      }

      // ユーザーネームまたは会員種別がない場合、Supabaseに初期値を設定
      const needsUsername = !user.user_metadata?.username;
      const needsMembershipType = !user.user_metadata?.membership_type;

      if (needsUsername || needsMembershipType) {
        console.log('初期値を設定中...');
        try {
          const updates: any = {};
          

          if (needsUsername) {
            // メールのローカル部分をユーザーネームとして使用
            const defaultUsername = user.email?.split('@')[0] || 'user';
            updates.username = defaultUsername;
          }
          
          if (needsMembershipType) {
            updates.membership_type = 'free';
          }

          const { error } = await supabase.auth.updateUser({
            data: updates
          });

          if (error) {
            console.error('初期値設定エラー:', error);
          } else {
            console.log('✅ 初期値設定完了:', updates);
            // ページをリロードして最新情報を取得
            setTimeout(() => {
              window.location.reload();
            }, 500);
          }
        } catch (err) {
          console.error('初期値設定失敗:', err);
        }
      }
    };

    initializeUserMetadata();
  }, [user]);

  // お気に入りの読み込み関数（外部から呼び出し可能にする）
  const loadFavorites = async () => {
    if (!user) {
      console.log('📋 お気に入り読み込み: ユーザー未ログイン');
      setFavorites(new Set());
      return;
    }

    try {
      console.log('📋 お気に入り読み込み開始');
      setLoadingFavorites(true);
      const response = await fetch('/api/favorites/list');
      const data = await response.json();
      
      console.log('📋 お気に入り読み込みAPIレスポンス:', { status: response.status, data });
      
      if (data.favorites && Array.isArray(data.favorites)) {
        // お気に入りリストをSetに変換（型アサーションでstring[]として扱う）
        const favoritesSet = new Set<string>(data.favorites as string[]);
        console.log('✅ お気に入り読み込み成功:', { 
          count: favoritesSet.size, 
          favorites: Array.from(favoritesSet).slice(0, 10),
          allFavorites: Array.from(favoritesSet) // デバッグ用：全お気に入りを表示
        });
        setFavorites(favoritesSet);
        // 状態更新を確認
        console.log('📋 setFavorites呼び出し完了、次のレンダリングで反映されます');
      } else if (data.error) {
        // エラーがあっても静かに処理（テーブルが存在しない場合など）
        console.warn('⚠️ お気に入り読み込み警告:', data.error);
        setFavorites(new Set());
      } else {
        console.log('📋 お気に入り読み込み: データなし');
        setFavorites(new Set());
      }
    } catch (error) {
      // ネットワークエラーなどは静かに処理
      console.error('❌ お気に入り読み込みエラー:', error);
      setFavorites(new Set());
    } finally {
      setLoadingFavorites(false);
    }
  };

  // お気に入りの読み込み（初回ロード時）
  useEffect(() => {
    loadFavorites();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    const storageKey = `phrase-bookmarks:${user?.id || 'guest'}`;
    const readLocal = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) return [];
        const seen = new Set<string>();
        const next: PhraseBookmark[] = [];
        for (const item of parsed) {
          const bookmark = normalizePhraseBookmark(item);
          if (!bookmark || seen.has(bookmark.phrase)) continue;
          seen.add(bookmark.phrase);
          next.push(bookmark);
        }
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      } catch {
        return [];
      }
    };
    (async () => {
      if (!user) {
        if (!cancelled) setPhraseBookmarks(readLocal());
        return;
      }
      try {
        const res = await fetch('/api/phrase-bookmarks');
        const data = await res.json();
        if (!cancelled && data.authenticated && Array.isArray(data.bookmarks)) {
          const seen = new Set<string>();
          const bookmarks: PhraseBookmark[] = [];
          for (const item of data.bookmarks) {
            const bookmark = normalizePhraseBookmark(item);
            if (!bookmark || seen.has(bookmark.phrase)) continue;
            seen.add(bookmark.phrase);
            bookmarks.push(bookmark);
          }
          setPhraseBookmarks(bookmarks);
          localStorage.setItem(storageKey, JSON.stringify(bookmarks));
          return;
        }
      } catch (error) {
        console.error('phrase bookmark load failed', error);
      }
      if (!cancelled) setPhraseBookmarks(readLocal());
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const upsertPhraseBookmark = async ({ phrase, source, query, translation }: PhraseBookmark) => {
    const trimmed = phrase.trim();
    if (!trimmed) return;
    const storageKey = `phrase-bookmarks:${user?.id || 'guest'}`;
    const exists = phraseBookmarks.some((item) => item.phrase === trimmed);
    const next = exists
      ? phraseBookmarks.filter((item) => item.phrase !== trimmed)
      : [{ phrase: trimmed, source, query: query || trimmed, translation }, ...phraseBookmarks];
    setPhraseBookmarks(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    if (!user) return;
    try {
      const res = await fetch('/api/phrase-bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phrase: trimmed, source, query: query || trimmed, translation }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.bookmarks)) {
        setPhraseBookmarks(data.bookmarks);
        localStorage.setItem(storageKey, JSON.stringify(data.bookmarks));
      }
    } catch (error) {
      console.error('phrase bookmark save failed', error);
    }
  };

  const openLineRegistration = () => {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('q') || '').trim();
    if (q) rememberLineEntry(q);
    const next = safeLineEntryPath(window.location.pathname + window.location.search) || (window.location.pathname + window.location.search);
    router.push('/login?signup=1&redirect=' + encodeURIComponent(next));
  };

  const togglePhraseBookmark = async () => {
    const phrase = slangReadingText.trim();
    if (!phrase) return;
    if (lineGuestEntry && !user) {
      openLineRegistration();
      return;
    }
    await upsertPhraseBookmark({
      phrase,
      source: bookmarkReplay?.source || 'cantonese',
      query: (bookmarkReplay?.query || phrase).trim(),
      translation: bookmarkTranslationText(result?.originalText || result?.japaneseTranslation),
    });
  };

  const toggleInterpreterBookmark = (spoken: string, translated: string) => {
    const spokenText = spoken.trim();
    const translatedText = bookmarkTranslationText(translated);
    if (interpreterDirection === 'yue-to-ja') {
      const phrase = spokenText || translatedText;
      if (!phrase) return;
      void upsertPhraseBookmark({
        phrase,
        source: 'cantonese',
        query: phrase,
        translation: translatedText,
      });
      return;
    }
    const phrase = translatedText;
    if (!phrase) return;
    void upsertPhraseBookmark({
      phrase,
      source: 'cantonese',
      query: phrase,
      translation: spokenText,
    });
  };
  // お気に入りの追加/削除
  const toggleFavorite = async (word: Word, categoryId: string) => {
    if (!user) {
      console.warn('お気に入り登録: ユーザーがログインしていません');
      return; // ログインしていない場合は静かに処理
    }

    // categoryIdが空の場合は警告を出す
    if (!categoryId || categoryId.trim() === '') {
      console.error('categoryIdが空です。word:', word, 'currentCategory:', currentCategory, 'selectedNoteCategory:', selectedNoteCategory, 'selectedCategory:', selectedCategory);
      alert('エラー: カテゴリーIDが取得できませんでした。ページをリロードしてください。');
      return;
    }

    // デバッグログ（本番環境では削除推奨）
    console.log('🔍 お気に入り登録試行:', {
      wordChinese: word.chinese,
      wordJapanese: word.japanese,
      categoryId,
      selectedNoteCategory,
      currentCategoryId: currentCategory?.id,
      selectedCategory
    });

    const favoriteKey = `${categoryId}:${word.chinese}`;
    const isFavorite = favorites.has(favoriteKey);
    
    console.log('📌 お気に入り状態:', { favoriteKey, isFavorite, favoritesSize: favorites.size });

    try {
      if (isFavorite) {
        // 削除
        const response = await fetch('/api/favorites/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            wordChinese: word.chinese,
            categoryId: categoryId
          })
        });

        const data = await response.json();
        console.log('📥 お気に入り削除APIレスポンス:', { status: response.status, data });
        if (data.success) {
          console.log('✅ お気に入り削除成功');
          // お気に入りリストを再読み込みして最新状態を反映
          await loadFavorites();
        } else {
          console.error('❌ お気に入り削除失敗:', data);
          // テーブル未作成の場合はエラーを表示
          if (data.requiresTable || (data.error && (data.error.includes('テーブル') || data.error.includes('Could not find the table') || data.error.includes('schema cache')))) {
            alert(`⚠️ お気に入り機能を使用するには、Supabaseでテーブルを作成する必要があります。\n\n${data.details || 'SupabaseのSQL Editorで docs/favorites-table.sql を実行してください。'}\n\n※ テーブル作成後、ページをリロードしてください。`);
            return; // ローカル状態から削除しない
          } else {
            const errorMsg = data.error || data.message || 'お気に入りの削除に失敗しました';
            if (errorMsg.includes('Could not find') || errorMsg.includes('schema cache') || errorMsg.includes('relation')) {
              alert(`⚠️ お気に入り機能を使用するには、Supabaseでテーブルを作成する必要があります。\n\nSupabaseのSQL Editorで docs/favorites-table.sql を実行してください。\n\n※ テーブル作成後、ページをリロードしてください。`);
            } else {
              alert(errorMsg);
            }
          }
        }
      } else {
        // 追加
        // 会員種別による制限チェック（早期チェック - UX向上のため）
        // 注意: 最終的な制限チェックはバックエンドで行われる
        if (membershipType === 'free' && favorites.size >= 6) {
          alert('ブロンズ会員は6個までしかお気に入りを登録できません。');
          return;
        }

        const response = await fetch('/api/favorites/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            wordChinese: word.chinese,
            wordJapanese: word.japanese,
            categoryId: categoryId
          })
        });

        const data = await response.json();
        
        console.log('📥 APIレスポンス:', { status: response.status, data });
        
        // レスポンスステータスをチェック（403は制限エラー）
        if (response.status === 403) {
          // バックエンドからの制限エラーを表示
          const errorMsg = data.error || 'ブロンズ会員はお気に入りを6個までしか保存できません。';
          console.warn('⚠️ お気に入り登録制限:', errorMsg);
          alert(errorMsg);
          return;
        }
        
        if (data.success) {
          console.log('✅ お気に入り登録成功');
          // お気に入りリストを再読み込みして最新状態を反映
          await loadFavorites();
        } else {
          console.error('❌ お気に入り登録失敗:', data);
          // テーブル未作成の場合は明確にエラーを表示
          if (data.requiresTable || (data.error && (data.error.includes('テーブル') || data.error.includes('Could not find the table') || data.error.includes('schema cache')))) {
            alert(`⚠️ お気に入り機能を使用するには、Supabaseでテーブルを作成する必要があります。\n\n${data.details || 'SupabaseのSQL Editorで docs/favorites-table.sql を実行してください。'}\n\n※ テーブル作成後、ページをリロードしてください。`);
            return; // ローカル状態には追加しない
          } else if ((data.error || '').includes('既にお気に入りに登録されています')) {
            // 既に登録されている場合は静かに処理
            console.warn('既にお気に入りに登録されています');
          } else {
            // その他のエラーは表示（ただし、テーブル未検出の可能性もチェック）
            const errorMsg = data.error || data.message || 'お気に入りの追加に失敗しました';
            if (errorMsg.includes('Could not find') || errorMsg.includes('schema cache') || errorMsg.includes('relation')) {
              alert(`⚠️ お気に入り機能を使用するには、Supabaseでテーブルを作成する必要があります。\n\nSupabaseのSQL Editorで docs/favorites-table.sql を実行してください。\n\n※ テーブル作成後、ページをリロードしてください。`);
            } else {
              alert(errorMsg);
            }
          }
        }
      }
    } catch (error: any) {
      // ネットワークエラーなどは静かに処理
      console.error('お気に入り操作エラー:', error);
    }
  };

  // 長押し処理用のフラグ
  const longPressCompletedRef = useRef(false);
  
  // 長押し開始
  const handleLongPressStart = (word: Word, categoryId: string, e: React.TouchEvent | React.MouseEvent) => {
    // 既に長押しが進行中の場合は処理しない
    if (longPressTimerRef.current) {
      return;
    }
    
    // デバッグログ
    console.log('👆 長押し開始:', { wordChinese: word.chinese, categoryId, selectedNoteCategory, currentCategoryId: currentCategory?.id });
    
    longPressCompletedRef.current = false;
    longPressWordRef.current = { word, categoryId };
    
    longPressTimerRef.current = setTimeout(() => {
      if (longPressWordRef.current) {
        longPressCompletedRef.current = true;
        playHapticAndSound();
        console.log('⏰ 長押し完了、お気に入り登録実行:', { 
          wordChinese: longPressWordRef.current.word.chinese, 
          categoryId: longPressWordRef.current.categoryId 
        });
        toggleFavorite(longPressWordRef.current.word, longPressWordRef.current.categoryId);
        // タイマーと参照をクリア
        longPressTimerRef.current = null;
        longPressWordRef.current = null;
      }
    }, 800); // 800ms長押し（少し長めに）
  };

  // 長押し終了
  const handleLongPressEnd = (e?: React.TouchEvent | React.MouseEvent) => {
    const wasLongPress = longPressCompletedRef.current;
    
    // 長押しが完了していた場合のみイベントを止める
    if (wasLongPress) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      // フラグを少し遅延してリセット（onClickを防ぐため）
      setTimeout(() => {
        longPressCompletedRef.current = false;
      }, 300);
    } else {
      // 長押しが完了していない場合はタイマーをクリア（通常クリックを許可）
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      longPressWordRef.current = null;
      longPressCompletedRef.current = false;
    }
  };

  // ユーザーネーム変更処理
  const handleUsernameChange = async () => {
    console.log('=== ユーザーネーム変更開始 ===');
    setUsernameError(null);
    setUsernameSuccess(false);

    // 入力チェック
    if (!newUsername || newUsername.trim() === '') {
      const errorMsg = 'ユーザーネームを入力してください';
      console.log('エラー:', errorMsg);
      setUsernameError(errorMsg);
      alert(errorMsg);
      return;
    }

    // 長さチェック
    if (newUsername.length < 2) {
      const errorMsg = 'ユーザーネームは2文字以上である必要があります';
      console.log('エラー:', errorMsg);
      setUsernameError(errorMsg);
      alert(errorMsg);
      return;
    }

    if (newUsername.length > 50) {
      const errorMsg = 'ユーザーネームは50文字以内である必要があります';
      console.log('エラー:', errorMsg);
      setUsernameError(errorMsg);
      alert(errorMsg);
      return;
    }

    try {
      console.log('Supabaseでユーザーネーム更新を実行...');
      const { data, error } = await supabase.auth.updateUser({
        data: {
          username: newUsername.trim()
        }
      });

      console.log('Supabase応答 - data:', data);
      console.log('Supabase応答 - error:', error);

      if (error) {
        console.error('Supabaseエラー詳細:', error);
        throw error;
      }

      console.log('✅ ユーザーネーム変更成功！');
      setUsernameSuccess(true);
      setIsEditingUsername(false);
      alert('✅ ユーザーネームが正常に変更されました！');
      
      // ページをリロードしてユーザー情報を更新
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (err: any) {
      console.error('❌ ユーザーネーム変更エラー:', err);
      
      // エラーを完全に日本語化
      const errorMessage = err?.message || err?.error?.message || '';
      const msg = errorMessage.toLowerCase();
      
      let errorMsg = 'ユーザーネーム変更に失敗しました';
      
      // 既に使用されている
      if (msg.includes('already') || msg.includes('exists') || msg.includes('taken')) {
        errorMsg = 'このユーザーネームは既に使用されています';
      }
      // 無効な文字
      else if (msg.includes('invalid') || msg.includes('forbidden') || msg.includes('not allowed')) {
        errorMsg = 'ユーザーネームに使用できない文字が含まれています';
      }
      // 長さエラー
      else if (msg.includes('length') || msg.includes('too long') || msg.includes('too short')) {
        errorMsg = 'ユーザーネームは2文字以上50文字以内である必要があります';
      }
      // セッションエラー
      else if (msg.includes('session') || msg.includes('token') || msg.includes('unauthorized') || msg.includes('unauthenticated')) {
        errorMsg = 'セッションが無効です。再度ログインしてください';
      }
      // ネットワークエラー
      else if (msg.includes('network') || msg.includes('fetch') || msg.includes('connection')) {
        errorMsg = 'ネットワークエラーが発生しました。接続を確認してください';
      }
      // その他のエラー（英語メッセージは表示しない）
      else if (errorMessage) {
        errorMsg = 'ユーザーネーム変更に失敗しました。入力内容を確認してください';
      }
      
      setUsernameError(errorMsg);
      alert('❌ ' + errorMsg);
    }
    
    console.log('=== ユーザーネーム変更処理終了 ===');
  };

  // パスワード変更処理
  const handlePasswordChange = async () => {
    console.log('=== パスワード変更開始 ===');
    console.log('新しいパスワード:', newPassword ? '入力あり' : '入力なし');
    console.log('確認パスワード:', confirmPassword ? '入力あり' : '入力なし');
    
    setPasswordError(null);
    setPasswordSuccess(false);

    // 入力チェック
    if (!newPassword || !confirmPassword) {
      const errorMsg = 'パスワードを入力してください';
      console.log('エラー:', errorMsg);
      setPasswordError(errorMsg);
      alert(errorMsg);
      return;
    }

    // パスワードバリデーション
    if (newPassword.length < 6) {
      const errorMsg = 'パスワードは6文字以上である必要があります';
      console.log('エラー:', errorMsg);
      setPasswordError(errorMsg);
      alert(errorMsg);
      return;
    }

    // 英文字、数字、記号（英数字以外の文字）の組み合わせをチェック
    const hasLetter = /[a-zA-Z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);
    const hasSpecialChar = /[^a-zA-Z0-9]/.test(newPassword); // 英数字以外を記号として認識
    
    if (!hasLetter || !hasNumber || !hasSpecialChar) {
      const errorMsg = 'パスワードは英文字、数字、記号の組み合わせである必要があります';
      console.log('エラー:', errorMsg);
      console.log('  - 英文字:', hasLetter ? '✓' : '✗');
      console.log('  - 数字:', hasNumber ? '✓' : '✗');
      console.log('  - 記号:', hasSpecialChar ? '✓' : '✗');
      setPasswordError(errorMsg);
      alert(errorMsg);
      return;
    }

    if (newPassword !== confirmPassword) {
      const errorMsg = 'パスワードが一致しません';
      console.log('エラー:', errorMsg);
      setPasswordError(errorMsg);
      alert(errorMsg);
      return;
    }

    try {
      // セッション確認
      console.log('現在のユーザー情報:', user?.email);
      const { data: session } = await supabase.auth.getSession();
      console.log('セッション状態:', session ? 'あり' : 'なし');
      
      if (!session?.session) {
        throw new Error('ログインセッションが見つかりません。再度ログインしてください。');
      }

      console.log('Supabaseでパスワード更新を実行...');
      const { data, error } = await supabase.auth.updateUser({
        password: newPassword
      });

      console.log('Supabase応答 - data:', data);
      console.log('Supabase応答 - error:', error);
      console.log('Supabase応答 - error (full):', JSON.stringify(error, null, 2));

      if (error) {
        console.error('Supabaseエラー詳細:', {
          message: error.message,
          status: error.status,
          name: error.name,
          full_error: error
        });
        // エラーオブジェクト全体をthrowして、catch節で完全な情報を取得できるようにする
        throw { ...error, originalError: error };
      }

      console.log('✅ パスワード変更成功！');
      setPasswordSuccess(true);
      setNewPassword('');
      setConfirmPassword('');
      
      // アラートで成功を通知
      alert('✅ パスワードが正常に変更されました！');
      
      setTimeout(() => {
        setShowPasswordChange(false);
        setPasswordSuccess(false);
        setShowNewPassword(false);
        setShowConfirmPassword(false);
      }, 2000);
    } catch (err: any) {
      console.error('❌ パスワード変更エラー:', err);
      console.error('❌ パスワード変更エラー（完全）:', JSON.stringify(err, null, 2));
      
      // errorオブジェクトからメッセージを取得（様々なパターンを試す）
      let errorMessage = '';
      if (err?.message) {
        errorMessage = String(err.message);
      } else if (err?.error?.message) {
        errorMessage = String(err.error.message);
      } else if (err?.originalError?.message) {
        errorMessage = String(err.originalError.message);
      } else if (typeof err === 'string') {
        errorMessage = err;
      } else if (err?.toString && err.toString() !== '[object Object]') {
        errorMessage = err.toString();
      }
      
      console.log('🔍 抽出したエラーメッセージ:', errorMessage);
      
      // Supabaseエラーを完全に日本語化（英語メッセージは絶対に表示しない）
      const msg = errorMessage.toLowerCase();
      let errorMsg = 'パスワード変更に失敗しました';
      
      // 同じパスワードのエラー（様々な表現を完全カバー）
      if (msg.includes('different') || 
          msg.includes('should be different') ||
          msg.includes('must be different') ||
          msg.includes('new password should be different') ||
          msg.includes('new password must be different') ||
          (msg.includes('same') && msg.includes('password'))) {
        errorMsg = '新しいパスワードは現在のパスワードと異なる必要があります';
      }
      // パスワードが弱すぎる
      else if (msg.includes('weak') || msg.includes('strength') || msg.includes('too simple')) {
        errorMsg = 'パスワードが弱すぎます。より強力なパスワードを使用してください';
      }
      // パスワード長エラー
      else if (msg.includes('length') || msg.includes('too short') || msg.includes('too long')) {
        errorMsg = 'パスワードの長さが不正です。6文字以上で設定してください';
      }
      // パスワード形式エラー
      else if (msg.includes('format') || msg.includes('invalid') || msg.includes('must contain')) {
        errorMsg = 'パスワードの形式が不正です。英文字、数字、記号を含めてください';
      }
      // セッションエラー
      else if (msg.includes('session') || msg.includes('token') || msg.includes('unauthorized') || msg.includes('unauthenticated')) {
        errorMsg = 'セッションが無効です。再度ログインしてください';
      }
      // ユーザーが見つからない
      else if (msg.includes('user not found') || msg.includes('user does not exist')) {
        errorMsg = 'ユーザーが見つかりません。再度ログインしてください';
      }
      // ネットワークエラー
      else if (msg.includes('network') || msg.includes('fetch') || msg.includes('connection')) {
        errorMsg = 'ネットワークエラーが発生しました。接続を確認してください';
      }
      // レート制限
      else if (msg.includes('rate limit') || msg.includes('too many requests')) {
        errorMsg = 'リクエストが多すぎます。しばらく待ってから再度お試しください';
      }
      // その他のエラー（必ず日本語メッセージを返す）
      // 何があっても英語メッセージは表示しない
      
      console.log('🔍 エラーメッセージ判定前:', { errorMsg, msg, errorMessage });
      
      // 最終チェック：英語が含まれている場合は必ず日本語に置き換え
      // エラーメッセージに英語が含まれている場合、完全に日本語化する
      let finalErrorMessage = errorMsg;
      
      // 英語文字が含まれているかチェック（絵文字や記号は除外）
      const hasEnglish = /[a-zA-Z]/.test(finalErrorMessage);
      
      if (hasEnglish && !finalErrorMessage.includes('✅') && !finalErrorMessage.includes('❌')) {
        // 英語が含まれている場合は、完全に日本語の汎用メッセージに置き換え
        finalErrorMessage = 'パスワード変更に失敗しました。入力内容を確認してください';
        console.log('⚠️ 英語が検出されたため、日本語メッセージに置き換えました');
      }
      
      // さらに厳密にチェック：英語のみのメッセージがないか確認
      if (finalErrorMessage.match(/^[a-zA-Z\s:.,!?-]+$/)) {
        finalErrorMessage = 'パスワード変更に失敗しました。入力内容を確認してください';
        console.log('⚠️ 英語のみのメッセージが検出されたため、日本語メッセージに置き換えました');
      }
      
      console.log('✅ 最終エラーメッセージ（日本語保証）:', finalErrorMessage);
      
      // 確実に日本語のみのメッセージを設定
      setPasswordError(finalErrorMessage);
      alert('❌ ' + finalErrorMessage);
    }
    
    console.log('=== パスワード変更処理終了 ===');
  };

  // 会員種別のラベル取得
  const getMembershipLabel = (type: 'free' | 'subscription' | 'lifetime') => {
    switch (type) {
      case 'free':
        return 'ブロンズ（無料）';
      case 'subscription':
        return 'シルバー（月額）';
      case 'lifetime':
        return 'ゴールド（年間一括割引）';
      default:
        return 'ブロンズ（無料）';
    }
  };

  // 会員種別のアイコン取得
  const getMembershipIcon = (type: 'free' | 'subscription' | 'lifetime') => {
    switch (type) {
      case 'free':
        return '🥉';
      case 'subscription':
        return '🥈';
      case 'lifetime':
        return '🏆';
      default:
        return '🥉';
    }
  };
  // 会員種別の色取得
  const getMembershipColor = (type: 'free' | 'subscription' | 'lifetime') => {
    switch (type) {
      case 'free':
        return {
          border: '#cd7f32',
          bg: '#fef3c7',
          gradient: 'linear-gradient(135deg, #fef3c7 0%, #f59e0b 100%)'
        };
      case 'subscription':
        return {
          border: '#c0c0c0',
          bg: '#f3f4f6',
          gradient: 'linear-gradient(135deg, #f3f4f6 0%, #9ca3af 100%)'
        };
      case 'lifetime':
        return {
          border: '#ffd700',
          bg: '#fef9c3',
          gradient: 'linear-gradient(135deg, #fef9c3 0%, #fbbf24 100%)'
        };
      default:
        return {
          border: '#cd7f32',
          bg: '#fef3c7',
          gradient: 'linear-gradient(135deg, #fef3c7 0%, #f59e0b 100%)'
        };
    }
  };

  // 会員種別の切り替え処理
  const handleMembershipChange = async (newType: 'free' | 'subscription' | 'lifetime') => {
    console.log('🔄 handleMembershipChange called:', { 
      currentType: membershipType, 
      newType,
      isMobile 
    });
    
    // 現在の会員種別と同じ場合は何もしない
    if (membershipType === newType) {
      console.log('⚠️ 同じプランなのでスキップ');
      return;
    }

    // ダウングレードかどうかを判定
    const isDowngrading = (
      (membershipType === 'lifetime' && (newType === 'subscription' || newType === 'free')) ||
      (membershipType === 'subscription' && newType === 'free')
    );
    
    console.log('💰 プラン変更処理:', { isDowngrading, newType });
    
    // アカウントメニューを閉じる（モバイルの場合）
    if (showAccountMenu) {
      setShowAccountMenu(false);
    }
    
    // すべての変更で料金モーダルを表示
    setIsDowngrade(isDowngrading);
    setSelectedPlan(newType);
    setUpgradeNotice('');
    setShowPricingModal(true);
    
    console.log('✅ プラン変更モーダルを表示');
  };

  // Stripe決済処理（アップグレード/ダウングレード）
  const handleStripeCheckout = async (plan: 'free' | 'subscription' | 'lifetime') => {
    if (!user) {
      alert('ログインが必要です。');
      return;
    }

    // ダウングレードかどうかを判定
    const isDowngrading = (
      (membershipType === 'lifetime' && (plan === 'subscription' || plan === 'free')) ||
      (membershipType === 'subscription' && plan === 'free')
    );

    // ダウングレードの場合、有効期限を確認
    if (isDowngrading) {
      const expiresAt = user.user_metadata?.subscription_expires_at;
      
      if (expiresAt) {
        const expirationDate = new Date(expiresAt);
        const now = new Date();
        
        // 有効期限が未来の場合、ダウングレード不可
        if (now < expirationDate) {
          const formattedDate = `${expirationDate.getFullYear()}年${expirationDate.getMonth() + 1}月${expirationDate.getDate()}日`;
          const currentPlanName = membershipType === 'lifetime' ? 'ゴールド会員' : membershipType === 'subscription' ? 'シルバー会員' : 'ブロンズ会員';
          
          alert(
            `⚠️ ダウングレードできません\n\n` +
            `${currentPlanName}の有効期限は${formattedDate}までです。\n` +
            `有効期限終了後、ダウングレードが可能になります。`
          );
          
          setShowPricingModal(false);
          setSelectedPlan(null);
          setIsDowngrade(false);
          setCouponCode('');
          return;
        }
      }
    }

    // ブロンズ（free）へのダウングレード処理
    if (plan === 'free') {
      try {
        // 既存のサブスクリプションを確認
        const existingSubscriptionId = user?.user_metadata?.stripe_subscription_id;
        
        if (existingSubscriptionId) {
          // サブスクリプションをキャンセル（期間終了時に自動キャンセル）
          const response = await fetch('/api/stripe/cancel-subscription', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subscriptionId: existingSubscriptionId,
              userId: user.id
            })
          });

          if (!response.ok) {
            let errorMessage = 'サブスクリプションのキャンセルに失敗しました';
            try {
              const errorData = await response.json();
              errorMessage = errorData.error || errorData.details || errorMessage;
            } catch (e) {
              errorMessage = `エラー: ${response.status} ${response.statusText}`;
            }
            throw new Error(errorMessage);
          }

          const result = await response.json();
          const expiresAt = result.expiresAt || result.currentPeriodEnd;
          
          if (!expiresAt) {
            throw new Error('有効期限の取得に失敗しました');
          }
          
          setShowPricingModal(false);
          setSelectedPlan(null);
          setIsDowngrade(false);
          setCouponCode('');
          
          const expiresDate = new Date(expiresAt);
          const formattedDate = `${expiresDate.getFullYear()}年${expiresDate.getMonth() + 1}月${expiresDate.getDate()}日`;
          alert(`サブスクリプションをキャンセルしました。\n${formattedDate}までは現在のプランをご利用いただけます。`);
        } else {
          // サブスクリプションがない場合は即座にブロンズに変更
          const { error } = await supabase.auth.updateUser({
            data: {
              membership_type: plan
            }
          });

          if (error) throw error;

          const { data: { user: updatedUser }, error: getUserError } = await supabase.auth.getUser();
          
          if (getUserError) {
            console.error('ユーザー情報の再取得エラー:', getUserError);
          } else if (updatedUser) {
            setUser(updatedUser);
            setMembershipType(plan);
          } else {
            setMembershipType(plan);
          }

          setShowPricingModal(false);
          setSelectedPlan(null);
          setIsDowngrade(false);
          setCouponCode('');
          
          alert('ブロンズ会員に変更しました！');
        }
      } catch (err: any) {
        console.error('ダウングレードエラー:', err);
        alert('エラーが発生しました: ' + err.message);
        setShowPricingModal(true);
      }
      return;
    }

    // アップグレードの場合は確認ダイアログを表示
    const isUpgrade = (
      (membershipType === 'free' && (plan === 'subscription' || plan === 'lifetime')) ||
      (membershipType === 'subscription' && plan === 'lifetime')
    );

    if (isUpgrade) {
      const planName = plan === 'subscription' ? 'シルバー会員' : plan === 'lifetime' ? 'ゴールド会員' : 'ブロンズ会員';
      const currentPlanName = membershipType === 'free' ? 'ブロンズ会員' : membershipType === 'subscription' ? 'シルバー会員' : 'ゴールド会員';
      
      const confirmed = confirm(
        `${currentPlanName}から${planName}にアップグレードしますか？\n\n` +
        `この操作により、決済画面に移動します。`
      );
      
      if (!confirmed) {
        return; // キャンセルされた場合は処理を中断
      }
    }

    try {
      setShowPricingModal(false);
      
      const response = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          plan,
          userId: user.id,
          email: user.email,
          currency: selectedCurrency,
          couponCode: couponCode || undefined, // クーポンコードがある場合のみ送信
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.details || 'Checkout session creation failed');
      }

      const data = await response.json();

      // 既に同じプランが有効な場合のみ処理
      // プラン変更の場合は、必ずCheckout Sessionを作成して決済画面にリダイレクト
      if (data.alreadyActive) {
        console.log('✅ 既に同じプランが有効です:', data);
        
        // ユーザー情報を再取得してUIを更新
        const { data: { user: updatedUser }, error: getUserError } = await supabase.auth.getUser();
        
        if (getUserError) {
          console.error('ユーザー情報の再取得エラー:', getUserError);
        } else if (updatedUser) {
          setUser(updatedUser);
          const newMembershipType = updatedUser.user_metadata?.membership_type || data.plan || 'free';
          setMembershipType(newMembershipType);
        }

        setShowPricingModal(false);
        setSelectedPlan(null);
        setIsDowngrade(false);
        setCouponCode('');
        
        const planName = data.plan === 'subscription' ? 'シルバー会員' : data.plan === 'lifetime' ? 'ゴールド会員' : 'ブロンズ会員';
        alert(`既に${planName}プランが有効です。`);
        return;
      }

      // 新規作成の場合、Checkout URLにリダイレクト
      const { url } = data;

      if (url) {
        window.location.href = url;
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (err: any) {
      console.error('Stripe Checkout error:', err);
      alert('決済処理中にエラーが発生しました: ' + err.message);
      setShowPricingModal(true);
    }
  };

  const playClickSound = useCallback((options?: { useGain?: boolean; onEnded?: () => void }) => {
    if (!isClickSoundEnabled || !audioContextRef.current || !audioBufferRef.current) {
      if (options?.onEnded) {
        options.onEnded();
      }
      return;
    }

    const context = audioContextRef.current;
    const { useGain = false, onEnded } = options || {};

    const startPlayback = () => {
      const buffer = audioBufferRef.current;
      if (!buffer) {
        if (onEnded) {
          onEnded();
        }
        return;
      }

      try {
        const source = context.createBufferSource();
        source.buffer = buffer;

        if (onEnded) {
          source.onended = () => {
            onEnded();
          };
        }

        const gainNode = context.createGain();
        gainNode.gain.value = 0.1;
        source.connect(gainNode);
        gainNode.connect(context.destination);
        
        source.start(0);
      } catch (error) {
        console.log('クリック音再生失敗:', error);
        if (onEnded) {
          onEnded();
        }
      }
    };

    if (context.state === 'suspended') {
      context.resume().then(startPlayback).catch((error) => {
        console.error('クリック音AudioContext resumeエラー:', error);
        if (onEnded) {
          onEnded();
        }
      });
    } else {
      startPlayback();
    }
  }, [isClickSoundEnabled]);

  // 振動とクリック音の関数
  const playHapticAndSound = () => {
    // 振動 (Android のみ対応。iOSは未対応)
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(10); // 10ミリ秒の短い振動
    }
    
    playClickSound({ useGain: true });
  };

  const handleQuickConversionClick = useCallback(
    (button: QuickConversionButton) => {
    if (button.panel === 'weight') {
      const shouldClose = activeConversionPanel === 'weight' && weightBase === button.unit;
      setWeightBase(button.unit);
      setActiveConversionPanel(shouldClose ? null : 'weight');
        return;
      }

      if (button.panel === 'lengthImperial') {
      const shouldClose = activeConversionPanel === 'lengthImperial' && lengthBase === button.unit;
      setLengthBase(button.unit);
      setActiveConversionPanel(shouldClose ? null : 'lengthImperial');
        return;
      }

      if (button.panel === 'area') {
      const shouldClose = activeConversionPanel === 'area' && areaBase === button.unit;
      setAreaBase(button.unit);
      setActiveConversionPanel(shouldClose ? null : 'area');
        return;
      }

      if (button.panel === 'distance') {
      const shouldClose = activeConversionPanel === 'distance' && distanceBase === button.unit;
      setDistanceBase(button.unit);
      setActiveConversionPanel(shouldClose ? null : 'distance');
      }
    },
    [setActiveConversionPanel, setWeightBase, setLengthBase, setAreaBase, setDistanceBase]
  );

  const openConversionPanel = useCallback(
    (panel: ConversionPanel) => {
      if (activeConversionPanel === panel) {
        setActiveConversionPanel(null);
        return;
      }

      setActiveConversionPanel(panel);
      if (panel === 'currency') {
        if (currencyBase !== 'HKD') {
          setCurrencyBase('HKD');
        }
        fetchExchangeRate();
      }
      if (panel === 'weight' && weightBase !== 'lb') {
        setWeightBase('lb');
      }
      if (panel === 'lengthImperial' && lengthBase !== 'inch') {
        setLengthBase('inch');
      }
      if (panel === 'area' && areaBase !== 'squareInch') {
        setAreaBase('squareInch');
      }
      if (panel === 'distance' && distanceBase !== 'foot') {
        setDistanceBase('foot');
      }
    },
    [activeConversionPanel, areaBase, currencyBase, distanceBase, fetchExchangeRate, lengthBase, weightBase]
  );

  const cycleConversionPanel = useCallback(() => {
    const order: ConversionPanel[] = ['lengthImperial', 'area', 'distance', 'weight', 'currency'];
    const currentIndex = activeConversionPanel ? order.indexOf(activeConversionPanel) : -1;
    const nextPanel = order[(currentIndex + 1) % order.length];
    openConversionPanel(nextPanel);
  }, [activeConversionPanel, openConversionPanel]);

  const closeConversionPanel = useCallback(() => {
    setActiveConversionPanel(null);
  }, []);

  const [isMobile, setIsMobile] = useState(false);
  // モバイルでボタンが表示された時と言語切り替え時にヘルプを表示
  useEffect(() => {
    if (isMobile && buttonsAnimated && showButtons) {
      // ボタン表示完了後にヘルプを表示
      const timer = setTimeout(() => {
        setShowHelpPopups(true);
      }, 100); // ボタンアニメーション完了後に表示
      return () => clearTimeout(timer);
    } else if (!isMobile) {
      // PCの場合はヘルプを非表示
      setShowHelpPopups(false);
    }
  }, [isMobile, buttonsAnimated, showButtons, translationLanguage]);
  
  const MAX_TEXT_LINES = 80;
  
  const audioRef = useRef<HTMLAudioElement>(null); // 学習モード用
  const exampleAudioRef = useRef<HTMLAudioElement>(null); // 学習モード用
  const normalModeAudioRef = useRef<HTMLAudioElement>(null); // ノーマルモード用
  
  // Web Audio API用のGainNode（ノーマルモード用のみ）
  const normalModeAudioGainNodeRef = useRef<GainNode | null>(null);
  const normalModeAudioSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  
  // ボリューム状態（0.0-1.0）
  const [normalModeAudioVolume, setNormalModeAudioVolume] = useState(1.0);
  const [playbackSpeed, setPlaybackSpeed] = useState('1');
  const [examplePlaybackSpeed, setExamplePlaybackSpeed] = useState('1');
  const [showQuota, setShowQuota] = useState(false);
  const [convertDir, setConvertDir] = useState<'hk' | 'jp'>('jp');
  // 入力欄からの検索結果をノーマルモードでも表示するためのフラグ
  const [forceShowResult, setForceShowResult] = useState(false);
  // インポート状態（PDF/TXT/OCR）
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<number | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toneButtonKeyCounterRef = useRef(0);
  
  // 通訳利用回数の状態
  const [interpreterUsageCount, setInterpreterUsageCount] = useState<number>(0);
  const [interpreterUsageLimit, setInterpreterUsageLimit] = useState<number>(100);
  const [isCheckingQuota, setIsCheckingQuota] = useState(false);
  const lastImportWasOcrRef = useRef(false);
  
  // OCR利用回数の状態
  const [ocrUsageCount, setOcrUsageCount] = useState<number>(0);
  const [ocrUsageLimit, setOcrUsageLimit] = useState<number>(10);
  
  // 会員別のOCR文字数制限
  const getMaxTextLength = () => {
    if (membershipType === 'free') {
      return 1000; // ブロンズ会員: 1000文字まで
    }
    return 999999; // シルバー/ゴールド会員: 実質無制限
  };

  const ConvertButtonIcon = ({ src, alt }: { src: string; alt: string }) => (
    <img
      src={src}
      alt={alt}
      draggable={false}
      style={{
        height: isMobile ? '3.4rem' : '4rem',
        width: 'auto',
        maxWidth: '96%',
        objectFit: 'contain',
        display: 'block',
        pointerEvents: 'none',
      }}
    />
  );

  const Spinner = ({
    size = isMobile ? 18 : 20,
    borderColor = '#3b82f6',
    trackColor = 'rgba(59,130,246,0.25)',
    borderWidth,
  }: {
    size?: number;
    borderColor?: string;
    trackColor?: string;
    borderWidth?: number;
  }) => {
    const computedBorderWidth = borderWidth ?? Math.max(2, Math.round(size / 6));
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          border: `${computedBorderWidth}px solid ${trackColor}`,
          borderTopColor: borderColor,
          animation: 'spin 0.8s linear infinite',
        }}
      />
    );
  };

  const sanitizeImportedText = useCallback((raw: string): string => {
    if (!raw) return '';
    let normalized = raw.normalize('NFC').replace(/\r\n/g, '\n');
    normalized = normalized.replace(/[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}A-Za-z0-9０-９、。，．！？：；（）「」『』【】《》〈〉—…・¥￥\s]/gu, '');
    normalized = normalized.replace(/[ ]{2,}/g, ' ');
    normalized = normalized.replace(/\n{3,}/g, '\n\n');
    return normalized.trim();
  }, []);

  // iOS風アウトラインアイコン
  const FolderIcon = ({ size = 20, yOffset = 0 }: { size?: number; yOffset?: number }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        display: 'block',
        flexShrink: 0,
        transform: `translateY(${yOffset}px)`
      }}
    >
      <path
        d="M3.5 7.75C3.5 6.784 4.284 6 5.25 6H9l1.5 2h8.25c.966 0 1.75.784 1.75 1.75v7.5c0 .966-.784 1.75-1.75 1.75H5.25A1.75 1.75 0 0 1 3.5 17.25v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );

  const renderCalculatorButton = useCallback(
    (
      label: string,
      onClick: () => void,
      {
        variant = 'default',
        disabled = false,
        keyOverride,
        isDeleteButton = false,
      }: {
        variant?:
          | 'default'
          | 'function'
          | 'operator'
          | 'equal'
          | 'speak'
          | 'conversion'
          | 'panel'
          | 'cycle'
          | 'close'
          | 'conversionActive';
        disabled?: boolean;
        keyOverride?: string;
        isDeleteButton?: boolean;
      } = {}
    ) => {
      const palette = {
        default: {
          background: '#1f2937',
          color: '#e2e8f0',
          border: '#27324a',
          shadow: '0 6px 18px rgba(15,23,42,0.45)',
        },
        function: {
          background: '#273041',
          color: '#e2e8f0',
          border: '#323b52',
          shadow: '0 6px 18px rgba(15,23,42,0.4)',
        },
        operator: {
          background: '#9a5c17',
          color: '#fff7ed',
          border: '#a96c24',
          shadow: '0 8px 20px rgba(154,92,23,0.55)',
        },
        equal: {
          background: 'linear-gradient(145deg, #f97316, #ea580c)',
          color: '#ffffff',
          border: '#f97316',
          shadow: '0 10px 24px rgba(249,115,22,0.55)',
        },
        speak: {
          background: 'linear-gradient(145deg, #2563eb, #1d4ed8)',
          color: '#ffffff',
          border: '#2563eb',
          shadow: '0 10px 24px rgba(37,99,235,0.45)',
        },
        conversion: {
          background: '#1f2937',
          color: '#e2e8f0',
          border: '#27324a',
          shadow: '0 6px 18px rgba(15,23,42,0.38)',
        },
        panel: {
          background: '#182540',
          color: '#cbd5f5',
          border: '#22304a',
          shadow: '0 6px 18px rgba(23,37,64,0.32)',
        },
        cycle: {
          background: 'linear-gradient(145deg, #0ea5e9, #2563eb)',
          color: '#ffffff',
          border: '#1d4ed8',
          shadow: '0 10px 24px rgba(14,165,233,0.45)',
        },
        close: {
          background: '#1b2435',
          color: '#f8fafc',
          border: '#273449',
          shadow: '0 6px 18px rgba(15,23,42,0.4)',
        },
        conversionActive: {
          background: 'linear-gradient(145deg, #f97316, #ea580c)',
          color: '#ffffff',
          border: '#f97316',
          shadow: '0 10px 24px rgba(249,115,22,0.45)',
        },
      }[variant];

        const labelLines = label.split('\n');
        const hasMultiLine = labelLines.length > 1;

        const buttonKey = keyOverride ?? `${label}-${variant}`;

      return (
        <button
          key={buttonKey}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (disabled) {
              return;
            }
            playHapticAndSound();
            onClick();
          }}
          disabled={disabled}
          style={{
            borderRadius: '999px',
            border: `1px solid ${palette.border}`,
            fontWeight: 700,
            fontSize: isDeleteButton 
              ? (isMobile ? '1.8rem' : '2rem')
              : (isMobile ? '1.05rem' : '1.15rem'),
            background: palette.background,
            color: palette.color,
            boxShadow: palette.shadow,
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.55 : 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'transform 0.12s ease, box-shadow 0.12s ease, opacity 0.12s ease',
            touchAction: 'manipulation',
            WebkitTapHighlightColor: 'transparent',
            aspectRatio: '1 / 1',
            width: '100%',
            userSelect: 'none',
          }}
          onMouseEnter={(e) => {
            if (!disabled) {
              e.currentTarget.style.transform = 'translateY(-2px)';
            }
          }}
          onMouseLeave={(e) => {
            if (!disabled) {
              e.currentTarget.style.transform = 'translateY(0)';
            }
          }}
          onMouseDown={(e) => {
            if (!disabled) {
              e.currentTarget.style.transform = 'translateY(1px) scale(0.97)';
            }
          }}
          onMouseUp={(e) => {
            if (!disabled) {
              e.currentTarget.style.transform = 'translateY(-2px)';
            }
          }}
        >
            {hasMultiLine ? (
              <span
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  lineHeight: 1.05,
                  gap: '0.15rem',
                }}
              >
                {labelLines.map((line, index) => (
                  <span
                    key={`${buttonKey}-line-${index}`}
                    style={{
                      fontSize: index === 0 ? '1em' : '0.58em',
                      opacity: index === 0 ? 0.95 : 0.75,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {line}
                  </span>
                ))}
              </span>
            ) : (
              label
            )}
        </button>
      );
    },
    [isMobile, playHapticAndSound]
  );

  const handleSwapCurrencyBase = useCallback(() => {
    setActiveConversionPanel('currency');
    setCurrencyBase((prev) => (prev === 'HKD' ? 'JPY' : 'HKD'));
    fetchExchangeRate({ force: true });
  }, [fetchExchangeRate]);

  const handleCycleConversionBase = useCallback(() => {
    if (!activeConversionPanel) {
      return;
    }

    if (activeConversionPanel === 'currency') {
      handleSwapCurrencyBase();
      return;
    }

    if (activeConversionPanel === 'weight') {
      const order = WEIGHT_BUTTONS.map((btn) => btn.unit);
      const currentIndex = order.indexOf(weightBase);
      const nextUnit = order[(currentIndex + 1) % order.length];
      setWeightBase(nextUnit);
      setActiveConversionPanel('weight');
      return;
    }

    if (activeConversionPanel === 'lengthImperial') {
      const order = LENGTH_BUTTONS.map((btn) => btn.unit);
      const currentIndex = order.indexOf(lengthBase);
      const nextUnit = order[(currentIndex + 1) % order.length];
      setLengthBase(nextUnit);
      setActiveConversionPanel('lengthImperial');
      return;
    }

    if (activeConversionPanel === 'area') {
      const order = AREA_BUTTONS.map((btn) => btn.unit);
      const currentIndex = order.indexOf(areaBase);
      const nextUnit = order[(currentIndex + 1) % order.length];
      setAreaBase(nextUnit);
      setActiveConversionPanel('area');
      return;
    }

    if (activeConversionPanel === 'distance') {
      const order = DISTANCE_BUTTONS.map((btn) => btn.unit);
      const currentIndex = order.indexOf(distanceBase);
      const nextUnit = order[(currentIndex + 1) % order.length];
      setDistanceBase(nextUnit);
      setActiveConversionPanel('distance');
    }
  }, [activeConversionPanel, areaBase, distanceBase, handleSwapCurrencyBase, lengthBase, weightBase]);

  type QuickConversionButton =
    | { key: string; label: string; panel: 'weight'; unit: WeightBase }
    | { key: string; label: string; panel: 'lengthImperial'; unit: LengthBase }
    | { key: string; label: string; panel: 'area'; unit: AreaBase }
    | { key: string; label: string; panel: 'distance'; unit: DistanceBase };

  const conversionShortcutMap = useMemo<Record<string, QuickConversionButton>>(() => {
    const entries: Record<string, QuickConversionButton> = {};

    WEIGHT_BUTTONS.forEach(({ unit, primary, secondary }) => {
      entries[`weight-${unit}`] = {
        key: `weight-${unit}`,
        label: secondary ? `${primary}\n${secondary}` : primary,
        panel: 'weight',
        unit,
      };
    });

    LENGTH_BUTTONS.forEach(({ unit, primary, secondary }) => {
      entries[`length-${unit}`] = {
        key: `length-${unit}`,
        label: secondary ? `${primary}\n${secondary}` : primary,
        panel: 'lengthImperial',
        unit,
      };
    });

    AREA_BUTTONS.forEach(({ unit, primary, secondary }) => {
      entries[`area-${unit}`] = {
        key: `area-${unit}`,
        label: secondary ? `${primary}\n${secondary}` : primary,
        panel: 'area',
        unit,
      };
    });

    DISTANCE_BUTTONS.forEach(({ unit, primary, secondary }) => {
      entries[`distance-${unit}`] = {
        key: `distance-${unit}`,
        label: secondary ? `${primary}\n${secondary}` : primary,
        panel: 'distance',
        unit,
      };
    });

    return entries;
  }, []);

  type ConversionShortcutKey = keyof typeof conversionShortcutMap;
  type CalculatorFunctionAction = 'clear' | 'delete' | 'percent' | 'returnToCalculator';

  type CalculatorGridItem =
    | { key: string; type: 'conversion'; shortcutKey: ConversionShortcutKey }
    | { key: string; type: 'panel'; panel: ConversionPanel; label: string }
    | { key: string; type: 'cycle'; label: string }
    | { key: string; type: 'close'; label: string }
    | { key: string; type: 'function'; action: CalculatorFunctionAction; label: string; isDeleteButton?: boolean }
    | { key: string; type: 'digit'; digit: string }
    | { key: string; type: 'operator'; operator: CalculatorOperator; label: string }
    | { key: string; type: 'decimal'; label: string }
    | { key: string; type: 'equal'; label: string }
    | { key: string; type: 'speak'; label: string };

  const cleanExtractedText = (input: string): string => {
    if (!input) return '';

    const allowChar = /[0-9０-９A-Za-zＡ-Ｚａ-ｚ\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3000-\u303F\u3040-\u30FF\u31F0-\u31FF\uFF00-\uFFEF。，、．！？・：；「」『』（）［］｛｝【】《》〈〉『』「」［］｛｝（）ー—―〜～…‥・／％％￥¥＄＃＆＠＝＋－–—_·｡､，、！?？：；（）［］｛｝“”""''﹁﹂﹃﹄\u2010-\u203B]/;

    const normalized = input
      .normalize('NFC')
      .replace(/\r\n|\r|\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalized) return '';

    let reconstructed = '';
    for (const ch of normalized) {
      reconstructed += allowChar.test(ch) ? ch : ' ';
    }

    reconstructed = reconstructed.replace(/\s+/g, ' ').trim();
    if (!reconstructed) return '';

    const tokens = reconstructed.split(' ').filter(Boolean);
    const filteredTokens = tokens.filter((token) => {
      if (!token) return false;
      if (/^[，。、．！？・：；「」『』（）［］｛｝【】《》〈〉…―ー〜～・]+$/.test(token)) return true;
      if (/^[0-9０-９]+([.,．][0-9０-９]+)?$/.test(token)) return true;

      const cjkCount = (token.match(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g) || []).length;
      const kanaCount = (token.match(/[\u3040-\u30FF\u31F0-\u31FF]/g) || []).length;
      const fullWidthCount = (token.match(/[\uFF00-\uFFEF]/g) || []).length;
      const letterCount = (token.match(/[A-Za-zＡ-Ｚａ-ｚ]/g) || []).length;

      const effectiveLength =
        token.replace(/[，。、．！？・：；「」『』（）［］｛｝【】《》〈〉…―ー〜～・]/g, '').length || token.length;

      if (cjkCount + kanaCount + fullWidthCount >= Math.max(1, Math.ceil(effectiveLength * 0.4))) {
        return true;
      }

      if (letterCount >= 3 && /^[A-Za-zＡ-Ｚａ-ｚ]+$/.test(token)) {
        return true;
      }

      if ((letterCount > 0 && (cjkCount + kanaCount + fullWidthCount) > 0)) {
        return true;
      }

      return false;
    });

    if (filteredTokens.length === 0) {
      return reconstructed;
    }

    let cleaned = filteredTokens.join(' ');
    cleaned = cleaned
      .replace(/\s+([，。、．！？・：；）」』］｝】》〉])/g, '$1')
      .replace(/([（「『［｛【《〈])\s+/g, '$1')
      .trim();
    return cleaned;
  };

  const applyImportedText = (rawText: string) => {
    if (!rawText) return;

    const cleaned = cleanExtractedText(rawText);
    const candidate = cleaned || rawText.trim();

    if (!candidate) return;

    const maxLength = getMaxTextLength();
    if (membershipType === 'free' && candidate.length > maxLength) {
      const confirmMsg = `読み取ったテキストが1,000文字を超えています（${candidate.length}文字）。\n最初の1,000文字のみを入力欄に設定しますか？`;
      if (confirm(confirmMsg)) {
        setSearchQuery(candidate.slice(0, maxLength));
        alert('最初の1,000文字を入力欄に設定しました。');
      }
      return;
    }

    setSearchQuery(candidate);
  };

  // TXT読み込み
  const readTxt = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const textRaw = String(reader.result || '');
          // 正規化（両端空白・連続空白の縮約）
          const normalized = textRaw
            .replace(/\r\n/g, '\n')
            .replace(/\u00A0/g, ' ')
            .replace(/[\t\v\f]+/g, ' ')
            .trim();
          resolve(normalized.length > 4000 ? normalized.slice(0, 4000) : normalized);
        } catch (e) {
          reject(e);
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  };

  // PDFテキスト抽出（pdfjs-dist）- 中国語・広東語対応
  const extractTextFromPdf = async (file: File, onProgress?: (p: number) => void): Promise<string> => {
    const pdfjsLib: any = await import('pdfjs-dist');
    // CDNのworkerを設定（バンドル不要）
    if (pdfjsLib?.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
    }
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ 
      data: arrayBuffer,
      // 中国語・広東語のフォント埋め込みPDFに対応
      standardFontDataUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/standard_fonts/`,
      cMapUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/cmaps/`,
      cMapPacked: true,
    });
    const pdf = await loadingTask.promise;
    const maxPages = Math.min(pdf.numPages, 10); // 上限
    let fullText = '';
    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      // 中国語文字（簡体字・繁体字）を正しく抽出
      const strings = content.items.map((it: any) => {
        // フォント情報からエンコーディングを推測してテキストを取得
        let text = it.str || '';
        // エンコーディング変換を試みる
        try {
          // UTF-8として解釈
          if (text && typeof text === 'string') {
            // 不正な文字を除去
            text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '');
          }
        } catch (e) {
          console.warn('テキスト処理エラー:', e);
        }
        return text;
      });
      fullText += strings.join(' ') + '\n';
      if (onProgress) onProgress(Math.round((pageNum / maxPages) * 100));
    }
    // テキストの正規化とエンコーディング処理
    let normalized = fullText
      .replace(/\u00A0/g, ' ') // ノンブレーキングスペースを通常スペースに
      .replace(/[\t\v\f]+/g, ' ') // タブ等をスペースに
      .replace(/\s{3,}/g, ' ') // 連続する空白を1つに
      .trim();
    
    // UTF-8エンコーディングの確認と正規化
    try {
      const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(
        new TextEncoder().encode(normalized)
      );
      normalized = utf8Text || normalized;
    } catch (e) {
      console.warn('PDFエンコーディング変換エラー:', e);
    }
    
    return normalized.length > 4000 ? normalized.slice(0, 4000) : normalized;
  };
  // HEIC形式をJPEG/PNGに変換
  const convertHeicToJpeg = async (file: File): Promise<File> => {
    try {
      const heic2any = (await import('heic2any')).default;
      const convertedBlob = await heic2any({
        blob: file,
        toType: 'image/jpeg',
        quality: 0.9
      });
      
      // heic2anyは配列を返す可能性がある
      const blob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
      
      // BlobをFileオブジェクトに変換
      const convertedFile = new File([blob], file.name.replace(/\.heic$/i, '.jpg'), {
        type: 'image/jpeg',
        lastModified: Date.now()
      });
      
      return convertedFile;
    } catch (error) {
      console.error('HEIC変換エラー:', error);
      throw new Error('HEIC形式の変換に失敗しました。');
    }
  };
  // 画像OCR（Tesseract.js）- 広東語・中国語・日本語対応
  const runOcr = async (file: File, onProgress?: (p: number) => void): Promise<string> => {
    let imageFile = file;
    
    // HEIC形式の場合はJPEGに変換
    const fileName = file.name.toLowerCase();
    const fileType = file.type;
    if (fileName.endsWith('.heic') || fileName.endsWith('.heif') || fileType === 'image/heic' || fileType === 'image/heif') {
      if (onProgress) {
        onProgress(10); // 変換開始
      }
      imageFile = await convertHeicToJpeg(file);
      if (onProgress) {
        onProgress(20); // 変換完了
      }
    }
    
    const Tesseract: any = await import('tesseract.js');
    const { createWorker } = Tesseract as any;
    
    // createWorkerの新しいAPI形式を使用
    // 繁体字中国語を優先、次に日本語、最後に簡体字
    // chi_tra: 繁体字中国語（広東語含む、優先）、jpn: 日本語、chi_sim: 簡体字中国語
    const worker = await createWorker('chi_tra+jpn+chi_sim', 1, {});
    
    try {
      // PSM（Page Segmentation Mode）を設定して精度を向上
      // PSM 6: 単一の統一されたテキストブロックとして認識（縦書き・横書き混在対応）
      // PSM 11: 可能な限り多くのテキストを検出
      await worker.setParameters({
        tessedit_pageseg_mode: '3',
      });
      
      // Fileオブジェクトを直接渡す（arrayBufferではなく）
      // Tesseract.jsはFile、Blob、または画像URLを受け取る
      const result = await worker.recognize(imageFile);
      
      // 進捗を100%に設定
      if (onProgress) {
        onProgress(100);
      }
      
      await worker.terminate();
      
      // テキストの正規化とエンコーディング処理
      let text = String(result?.data?.text || '');
      
      // 改行をスペースに統一
      text = text.replace(/\r\n|\r|\n/g, ' ');
      
      // 句読点以外のスペースをすべて削除
      // 中国語・日本語文章では文字間のスペースは不要
      // 句読点（，。、．）の前後のスペースは保持（読みやすさのため）
      // ただし、句読点の前後に複数のスペースがある場合は1つに
      text = text
        // 句読点の前後にスペースを1つ追加（後で削除する前に統一）
        .replace(/([，。、．])\s*/g, '$1 ') // 句読点の後にスペースを追加
        .replace(/\s*([，。、．])/g, ' $1') // 句読点の前にスペースを追加
        // すべてのスペースを削除
        .replace(/\s+/g, '')
        // 句読点の前後にスペースを1つ追加（読みやすさのため）
        .replace(/([，。、．])/g, '$1 ')
        .trim();
      // エンコーディングの正規化（UTF-8に統一）
      try {
        // テキストが正しくUTF-8として解釈できるか確認
        const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(
          new TextEncoder().encode(text)
        );
        text = utf8Text || text;
      } catch (e) {
        // エンコーディング変換に失敗した場合は元のテキストを使用
        console.warn('エンコーディング変換エラー:', e);
      }
      // 会員別の文字数制限を適用
      const maxLength = getMaxTextLength();
      return text.length > maxLength ? text.slice(0, maxLength) : text;
    } catch (error) {
      await worker.terminate();
      throw error;
    }
  };
  
  // カテゴリーバーのスクロール状態
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const searchResultRef = useRef<HTMLDivElement>(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);

  useEffect(() => {
    // ユーザー情報の取得
    const getUser = async () => {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) {
        console.error('ユーザー取得エラー:', error);
      } else {
        setUser(user);
        setAuthChecked(true);
        // デバッグ: ユーザー情報を詳細にログ出力
        if (user) {
          console.log('=== 現在のユーザー情報（Supabase） ===');
          console.log('Email:', user.email);
          console.log('User ID:', user.id);
          console.log('Username (metadata):', user.user_metadata?.username);
          console.log('Membership Type (metadata):', user.user_metadata?.membership_type);
          console.log('Has Password:', user.identities?.some(i => i.provider === 'email'));
          console.log('Last Sign In:', user.last_sign_in_at);
          console.log('Updated At:', user.updated_at);
          console.log('Full Metadata:', JSON.stringify(user.user_metadata, null, 2));
          console.log('====================================');
        }
      }
    };
    getUser().finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    // モバイル判定
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem('home-theme');
    const next = saved === 'light' ? 'light' : 'dark';
    setColorTheme(next);
    document.documentElement.setAttribute('data-theme', next);
  }, []);

  const applyColorTheme = (next: 'dark' | 'light') => {
    setColorTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem('home-theme', next);
  };

  useEffect(() => {
    if (!showQuota && !showAccountMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showAccountMenu) setShowAccountMenu(false);
      else if (showQuota) setShowQuota(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showQuota, showAccountMenu]);

  // デフォルトカテゴリー保存処理
  const handleDefaultCategoryChange = async (newCategoryId: string) => {
    if (!user) {
      console.error('❌ ユーザーがログインしていません');
      alert('ログインが必要です。');
      return;
    }

    // シルバー・ゴールド会員のみ保存可能
    if (membershipType === 'free') {
      alert('ブロンズ会員はデフォルトカテゴリーの変更ができません。');
      return;
    }
    
    console.log('💾 デフォルトカテゴリー保存開始:', { 
      newCategoryId, 
      currentDefaultCategoryId: defaultCategoryId,
      membershipType,
      userId: user.id
    });
    
    setIsSavingDefaultCategory(true);
    try {
      // APIルートを使用してサーバー側で保存
      const response = await fetch('/api/user/update-default-category', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          default_category_id: newCategoryId
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.details || 'デフォルトカテゴリーの保存に失敗しました');
      }

      const result = await response.json();
      console.log('✅ デフォルトカテゴリー保存成功:', result);

      // サーバー側の保存を確認
      if (!result.verified) {
        console.warn('⚠️ サーバー側の保存確認ができませんでした');
      }
      
      // 状態を更新
      setShowCategoryPicker(false);
      
      // 🔄 リトライロジックでセッションをリフレッシュして最新の状態を取得
      let retryCount = 0;
      let finalUser = null;
      const maxRetries = 5; // 最大5回リトライ
      
      while (retryCount < maxRetries && !finalUser) {
        console.log(`🔄 ユーザー情報取得試行 ${retryCount + 1}/${maxRetries}...`);
        
        // セッションをリフレッシュ
        const { data: { session }, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          console.warn(`⚠️ セッションリフレッシュエラー（試行 ${retryCount + 1}/${maxRetries}）:`, refreshError);
        } else {
          console.log(`✅ セッションリフレッシュ成功（試行 ${retryCount + 1}/${maxRetries}）`);
        }
        
        // ユーザー情報を再取得
        const { data: { user: updatedUser }, error: getUserError } = await supabase.auth.getUser();
        
        if (getUserError) {
          console.error(`❌ ユーザー情報再取得エラー（試行 ${retryCount + 1}/${maxRetries}）:`, getUserError);
        } else if (updatedUser) {
          const savedCategoryId = updatedUser.user_metadata?.default_category_id;
          console.log(`📋 ユーザー情報取得（試行 ${retryCount + 1}/${maxRetries}）:`, {
            default_category_id: savedCategoryId,
            newCategoryId,
            isMatch: savedCategoryId === newCategoryId,
            allMetadata: updatedUser.user_metadata
          });
          
          // 保存された値が要求値と一致するか確認
          if (savedCategoryId === newCategoryId) {
            finalUser = updatedUser;
            console.log(`✅ デフォルトカテゴリーが正しく保存されていることを確認（試行 ${retryCount + 1}/${maxRetries}）`);
            break;
          } else {
            console.log(`⏳ デフォルトカテゴリーの反映を待機中（試行 ${retryCount + 1}/${maxRetries}）...`);
          }
        }
        
        retryCount++;
        
        // 次のリトライまで待機（指数バックオフ）
        if (retryCount < maxRetries) {
          const waitTime = Math.min(500 * Math.pow(1.5, retryCount), 2000); // 最大2秒
          await new Promise(resolve => setTimeout(resolve, waitTime));
        }
      }
      
      if (!finalUser) {
        // リトライが尽きた場合、最後にもう一度取得
        const { data: { user: lastUser }, error: lastError } = await supabase.auth.getUser();
        finalUser = lastUser;
        console.warn('⚠️ リトライが尽きました。最後のユーザー情報:', {
          default_category_id: finalUser?.user_metadata?.default_category_id,
          newCategoryId
        });
      }
      
      if (finalUser) {
        setUser(finalUser);
        // デフォルトカテゴリーIDを確実に更新
        const savedCategoryId = finalUser.user_metadata?.default_category_id;
        if (savedCategoryId) {
          setDefaultCategoryId(savedCategoryId);
          console.log('✅ デフォルトカテゴリーID更新完了:', savedCategoryId);
        } else {
          // フォールバック: APIレスポンスから取得
          setDefaultCategoryId(newCategoryId);
          console.warn('⚠️ メタデータから取得できないため、リクエスト値を使用:', newCategoryId);
        }
      }
      
      // 現在選択中のカテゴリーがデフォルトカテゴリーでない場合、デフォルトカテゴリーに切り替え
      const regularCategories = categories.filter(c => !c.id.startsWith('note_'));
      const newDefaultCategory = regularCategories.find(c => c.id === newCategoryId);
      if (newDefaultCategory) {
        console.log('🔄 カテゴリーをデフォルトカテゴリーに切り替え:', {
          categoryId: newCategoryId,
          categoryName: newDefaultCategory.name,
          wordsCount: newDefaultCategory.words?.length || 0
        });
        setSelectedCategory(newCategoryId);
        setCurrentCategory(newDefaultCategory);
        setCurrentWords(newDefaultCategory.words || []);
        // デフォルトカテゴリーを適用済みとしてマーク
        hasAppliedDefaultCategory.current = true;
      } else {
        console.error('❌ カテゴリーが見つかりません:', newCategoryId);
        alert(`カテゴリー「${newCategoryId}」が見つかりません。`);
      }
      
      alert('デフォルトカテゴリーを保存しました。次回のログイン時から適用されます。');
    } catch (err) {
      console.error('❌ デフォルトカテゴリー保存失敗:', err);
      alert(`デフォルトカテゴリーの保存に失敗しました: ${err instanceof Error ? err.message : '不明なエラー'}`);
    } finally {
      setIsSavingDefaultCategory(false);
    }
  };

  useEffect(() => {
    // カテゴリデータを読み込む（通常のカテゴリーのみ、Noteカテゴリーは除外）
    const regularCategories = categoriesData as Category[];
    setCategories(regularCategories);
  }, []);

  // ユーザー情報とデフォルトカテゴリーが読み込まれた後にカテゴリーを適用（初回ロード時のみ）
  const hasAppliedDefaultCategory = useRef(false);
  
  // userまたはdefaultCategoryIdが変更されたらリセット
  useEffect(() => {
    hasAppliedDefaultCategory.current = false;
    console.log('🔄 ユーザーまたはデフォルトカテゴリー変更検知、適用をリセット', {
      userId: user?.id,
      defaultCategoryId
    });
  }, [user?.id, defaultCategoryId]);
  
  useEffect(() => {
    // カテゴリーが読み込まれていない場合は待機
    if (categories.length === 0) {
      console.log('⏳ カテゴリー適用待機中:', { categoriesCount: categories.length });
      return;
    }
    
    // ユーザー情報が読み込まれるまで待機（ログインしている場合）
    if (user && !defaultCategoryId) {
      console.log('⏳ デフォルトカテゴリーID読み込み待機中:', { 
        hasUser: !!user, 
        defaultCategoryId 
      });
      return;
    }
    
    // 既にデフォルトカテゴリーを適用済みの場合はスキップ（ユーザーが手動でカテゴリーを選択した場合）
    if (hasAppliedDefaultCategory.current) {
      console.log('✅ デフォルトカテゴリーは既に適用済み、スキップ', {
        currentSelectedCategory: selectedCategory
      });
      return;
    }
    
    // デフォルトカテゴリーを適用（ユーザー設定がある場合はそれを使用、なければpronunciation）
    const regularCategories = categories.filter(c => !c.id.startsWith('note_'));
    if (regularCategories.length > 0) {
      // ユーザーがログインしている場合はdefaultCategoryIdを使用、そうでなければpronunciationを使用
      const targetCategoryId = user ? defaultCategoryId : 'pronunciation';
      const defaultCategory = regularCategories.find(c => c.id === targetCategoryId) || regularCategories.find(c => c.id === 'pronunciation') || regularCategories[0];
      
      console.log('🎯 デフォルトカテゴリーを適用:', { 
        targetCategoryId, 
        foundCategoryId: defaultCategory.id,
        categoryName: defaultCategory.name,
        hasUser: !!user,
        savedDefaultCategoryId: user?.user_metadata?.default_category_id,
        allUserMetadata: user?.user_metadata
      });
      
      setSelectedCategory(defaultCategory.id);
      setCurrentCategory(defaultCategory);
      setCurrentWords(defaultCategory.words || []);
      hasAppliedDefaultCategory.current = true;
      
      console.log('✅ カテゴリー適用完了:', {
        selectedCategory: defaultCategory.id,
        wordsCount: defaultCategory.words?.length || 0
      });
    }
  }, [user, defaultCategoryId, categories, selectedCategory]);
  
  // Noteサブカテゴリーバーのスクロール状態を初期化
  useEffect(() => {
    if (showNoteSubCategories && noteSubCategoryScrollRef.current) {
      const checkScroll = () => {
        if (noteSubCategoryScrollRef.current) {
          const { scrollWidth, clientWidth } = noteSubCategoryScrollRef.current;
          setShowNoteSubRightArrow(scrollWidth > clientWidth);
          setShowNoteSubLeftArrow(false);
        }
      };
      // 少し遅延して実行（レンダリング後に）
      setTimeout(checkScroll, 100);
      window.addEventListener('resize', checkScroll);
      return () => window.removeEventListener('resize', checkScroll);
    }
  }, [showNoteSubCategories]);

  // お気に入り画面での単語と元のcategoryIdのマッピングを保持
  const favoriteWordCategoryMapRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    if (selectedCategory === 'phrase-bookmarks') {
      setCurrentWords([]);
      setCurrentCategory({ id: 'phrase-bookmarks', name: 'ブックマーク', words: [] });
      setResult(null);
      setError(null);
      setSearchQuery('');
      setActiveWordId(null);
    } else if (selectedCategory === 'favorites') {
      // お気に入りカテゴリーの場合
      if (favorites.size === 0) {
        setCurrentWords([]);
        setCurrentCategory(null);
        favoriteWordCategoryMapRef.current.clear();
      } else {
        // お気に入り単語を取得
        const favoriteWords: Word[] = [];
        const categoryMap = new Map<string, string>(); // word.chinese -> categoryId
        favorites.forEach((favoriteKey) => {
          const [categoryId, wordChinese] = favoriteKey.split(':');
          
          // まず通常のカテゴリーから検索
          let category = categories.find(c => c.id === categoryId);
          let word: Word | undefined;
          
          if (category) {
            // 通常カテゴリーから単語を検索
            if (category.words) {
              word = category.words.find(w => w.chinese === wordChinese);
            }
            // practiceGroupsからも検索
            if (!word && category.practiceGroups) {
              category.practiceGroups.forEach(group => {
                const foundWord = group.words.find(w => w.chinese === wordChinese);
                if (foundWord) {
                  word = foundWord;
                }
              });
            }
          } else {
            // 通常カテゴリーに見つからない場合、Noteカテゴリーから検索
            const noteCategory = (noteCategoriesData as Category[]).find(c => c.id === categoryId);
            if (noteCategory && noteCategory.words) {
              word = noteCategory.words.find(w => w.chinese === wordChinese);
              category = noteCategory; // Noteカテゴリーを設定
            }
          }

          if (!word) {
            for (const candidate of categories) {
              word = candidate.words?.find(w => w.chinese === wordChinese);
              if (!word && candidate.practiceGroups) {
                for (const group of candidate.practiceGroups) {
                  const foundWord = group.words.find(w => w.chinese === wordChinese);
                  if (foundWord) {
                    word = foundWord;
                    break;
                  }
                }
              }
              if (word) break;
            }
          }
          
          // 単語が見つかった場合は追加
          if (word && !favoriteWords.find(w => w.chinese === wordChinese)) {
            favoriteWords.push({ ...word, chinese: word.chinese });
            categoryMap.set(word.chinese, categoryId); // 元のcategoryIdを保存
          }
        });
        favoriteWordCategoryMapRef.current = categoryMap; // マップを保存
        setCurrentWords(favoriteWords);
        setCurrentCategory({ id: 'favorites', name: 'お気に入り', words: favoriteWords });
      }
      // カテゴリーを切り替えた時に検索結果とアクティブな単語をクリア
      setResult(null);
      setError(null);
      setSearchQuery('');
      setActiveWordId(null);
    } else if (selectedCategory && categories.length > 0) {
      const category = categories.find(c => c.id === selectedCategory);
      if (category) {
        setCurrentCategory(category);
        setCurrentWords(category.words || []);
        if (preserveLineEntry.current) {
          preserveLineEntry.current = false;
        } else {
          setResult(null);
          setError(null);
          setSearchQuery('');
          setActiveWordId(null);
        }
      }
    } else if (selectedNoteCategory) {
      // Noteサブカテゴリーが選択された場合
      const noteCategory = (noteCategoriesData as Category[]).find(c => c.id === selectedNoteCategory);
      if (noteCategory) {
        setCurrentCategory(noteCategory);
        setCurrentWords(noteCategory.words || []);
        // カテゴリーを切り替えた時に検索結果とアクティブな単語をクリア
        setResult(null);
        setError(null);
        setSearchQuery('');
        setActiveWordId(null);
      }
    }
  }, [selectedCategory, selectedNoteCategory, categories, favorites]);

  const scrollCategoryBar = (direction: 1 | -1) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(180, Math.round(el.clientWidth * 0.72)), behavior: 'smooth' });
  };

  // カテゴリーバーのスクロール状態を更新
  const handleCategoryScroll = () => {
    if (categoryScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = categoryScrollRef.current;
      setShowLeftArrow(scrollLeft > 0);
      setShowRightArrow(scrollLeft < scrollWidth - clientWidth - 5);
    }
  };
  // カテゴリーバーのスクロール状態を初期化
  useEffect(() => {
    const checkScroll = () => {
      if (categoryScrollRef.current) {
        const { scrollWidth, clientWidth } = categoryScrollRef.current;
        setShowRightArrow(scrollWidth > clientWidth);
      }
    };
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [categories]);

  // 初期スクロール位置を設定（「発音表記について」ボタンが左端に来るように）
  useEffect(() => {
    if (categoryScrollRef.current) {
      // 常に左端（スクロール位置0）からスタート
      categoryScrollRef.current.scrollLeft = 0;
      
      // スクロール後に矢印の状態を更新
      handleCategoryScroll();
    }
  }, [categories]);

  // 設定画面が開かれたときにデバッグ情報を自動取得
  useEffect(() => {
    if (showSettings && user) {
      const fetchDebugInfo = async () => {
        setLoadingDebugInfo(true);
        try {
          const response = await fetch('/api/debug-user');
          const data = await response.json();
          if (data.success) {
            setDebugInfo(data.user);
            console.log('✅ Supabaseデータ確認完了:', data.user);
          } else {
            console.error('デバッグ情報取得エラー:', data.error);
          }
        } catch (error: any) {
          console.error('デバッグ情報取得エラー:', error.message);
        } finally {
          setLoadingDebugInfo(false);
        }
      };
      fetchDebugInfo();
    }
  }, [showSettings, user]);

  // 設定メニューの外側クリックで閉じる処理
  useEffect(() => {
    if (!showSettings) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      
      // 設定パネル内の要素をクリックした場合は何もしない
      const settingsPanel = document.querySelector('[data-settings-panel]');
      if (settingsPanel && settingsPanel.contains(target)) {
        return;
      }
      
      // アカウントメニューやその他の要素をクリックした場合も何もしない
      // （それらの要素自体がクリックを処理するため）
      if (target.closest('[data-settings-panel]')) {
        return;
      }
      
      // それ以外のクリックで設定を閉じる
      setShowSettings(false);
      setShowPasswordChange(false);
      setPasswordError(null);
      setPasswordSuccess(false);
      setNewPassword('');
      setConfirmPassword('');
    };

    // イベントリスナーを追加（少し遅延させて、設定メニューを開くクリックイベントが処理される前に閉じないようにする）
    const timeoutId = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside, true);
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('mousedown', handleClickOutside, true);
    };
  }, [showSettings]);

  // アカウントメニューの外側クリックで閉じる処理
  useEffect(() => {
    if (!showAccountMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      
      // アカウントメニュー内の要素をクリックした場合は何もしない
      const accountMenu = document.querySelector('[data-account-menu]');
      if (accountMenu && accountMenu.contains(target)) {
        return;
      }
      
      // アカウントメニューを開くボタンをクリックした場合は何もしない（トグル動作）
      if (target.closest('[data-account-menu-button]')) {
        return;
      }
      
      // それ以外のクリックでアカウントメニューを閉じる
      setShowAccountMenu(false);
    };

    // イベントリスナーを追加（少し遅延させて、メニューを開くクリックイベントが処理される前に閉じないようにする）
    const timeoutId = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside, true);
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('mousedown', handleClickOutside, true);
    };
  }, [showAccountMenu]);

  // プランカードモーダルのスクロール状態を初期化と背景スクロールの無効化
  useEffect(() => {
    if (showPricingModal && selectedPlan) {
      // 背景のスクロールを無効化
      const originalStyle = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = 'hidden';
      
      const checkScroll = () => {
        if (pricingModalScrollRef.current) {
          // 強制的に再計算を促すため、少し遅延
          requestAnimationFrame(() => {
            if (pricingModalScrollRef.current) {
              const { scrollTop, scrollHeight, clientHeight } = pricingModalScrollRef.current;
              const canScroll = scrollHeight > clientHeight;
              const isAtTop = scrollTop <= 10;
              const isAtBottom = scrollTop >= scrollHeight - clientHeight - 10;
              
              // スクロール可能な場合のみ矢印を表示
              if (canScroll) {
                setShowPricingModalTopArrow(!isAtTop);
                setShowPricingModalBottomArrow(!isAtBottom);
              } else {
                setShowPricingModalTopArrow(false);
                setShowPricingModalBottomArrow(false);
              }
            }
          });
        }
      };
      
      // 初回チェック（レンダリング後）
      setTimeout(checkScroll, 150);
      // リサイズ時にもチェック
      window.addEventListener('resize', checkScroll);
      // スクロール時にもチェック
      if (pricingModalScrollRef.current) {
        pricingModalScrollRef.current.addEventListener('scroll', checkScroll);
      }
      
      return () => {
        window.removeEventListener('resize', checkScroll);
        if (pricingModalScrollRef.current) {
          pricingModalScrollRef.current.removeEventListener('scroll', checkScroll);
        }
        document.body.style.overflow = originalStyle;
      };
    } else {
      // モーダルが閉じられたら背景スクロールを復元
      document.body.style.overflow = '';
      setShowPricingModalTopArrow(false);
      setShowPricingModalBottomArrow(false);
    }
  }, [showPricingModal, selectedPlan]);

  const promptConversionUpgrade = (reason: ConversionLimitReason) => {
    setUpgradeNotice(
      reason === 'chars'
        ? `翻訳は${CONVERSION_CHAR_LIMIT.toLocaleString()}文字までです。続きはシルバー会員またはゴールド会員でご利用ください。`
        : `変換ボタンは1日${CONVERSION_DAILY_LIMIT}回までです。続きはシルバー会員またはゴールド会員でご利用ください。`
    );
    setSelectedPlan('subscription');
    setIsDowngrade(false);
    setShowPricingModal(true);
  };

  const refreshConversionUsage = async () => {
    if (!user) {
      const usage = readGuestUsage();
      setConversionUsage({ chars: usage.chars, daily: guestUsageToday(usage) });
      return;
    }
    try {
      const [conversionRes, interpreterRes, ocrRes] = await Promise.all([
        fetch('/api/conversion-usage'),
        fetch('/api/interpreter/check-quota', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
        fetch('/api/ocr/check-quota', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
      ]);
      const conversionData = await conversionRes.json();
      if (conversionData.success && conversionData.logged) {
        setConversionUsage({ chars: conversionData.charsUsed || 0, daily: conversionData.dailyCount || 0 });
      }
      if (interpreterRes.ok) {
        const interpreterData = await interpreterRes.json();
        if (typeof interpreterData.usageCount === 'number' && interpreterData.limit !== -1) {
          setInterpreterUsageCount(interpreterData.usageCount);
          if (interpreterData.limit > 0) {
            setInterpreterUsageLimit(interpreterData.limit);
          }
        }
      }
      if (ocrRes.ok) {
        const ocrData = await ocrRes.json();
        if (typeof ocrData.usageCount === 'number' && ocrData.limit !== -1) {
          setOcrUsageCount(ocrData.usageCount);
          if (ocrData.limit > 0) {
            setOcrUsageLimit(ocrData.limit);
          }
        }
      }
    } catch {
      // 表示用の残数なので、失敗しても変換自体は次の確認で止める
    }
  };

  useEffect(() => {
    void refreshConversionUsage();
  }, [user]);

  useEffect(() => {
    const shown = Boolean((result && (isLearningMode || forceShowResult)) || slangReadingText);
    const el = searchResultRef.current;
    if (!shown || !el) return;
    const header = document.querySelector('.home-header');
    const headerHeight = header instanceof HTMLElement ? header.getBoundingClientRect().height : 0;
    const top = window.scrollY + el.getBoundingClientRect().top - headerHeight + 16;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [result, slangReadingText, forceShowResult, isLearningMode]);

  const reserveConversion = async (direction: ConversionDirection, query: string) => {
    const charCount = query.trim().length;
    if (charCount < 1) return true;
    if (!user) {
      const result = recordGuestUsage(charCount);
      const usage = readGuestUsage();
      setConversionUsage({ chars: usage.chars, daily: guestUsageToday(usage) });
      if (result !== 'ok') {
        promptConversionUpgrade(result);
        return false;
      }
      return true;
    }
    const limited = membershipType === 'free';
    try {
      const response = await fetch('/api/conversion-usage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction, charCount }),
      });
      const data = await response.json();
      if (typeof data.charsUsed === 'number') {
        setConversionUsage({ chars: data.charsUsed, daily: data.dailyCount || 0 });
      }
      if (data.allowed === false) {
        promptConversionUpgrade(data.reason === 'daily' ? 'daily' : 'chars');
        return false;
      }
      if (!response.ok && limited) {
        setError('利用状況を確認できませんでした');
        return false;
      }
      return true;
    } catch {
      if (limited) {
        setError('利用状況を確認できませんでした');
        return false;
      }
      return true;
    }
  };

  const handleSearch = async (query: string, options?: { slangReading?: boolean | 'translated' }) => {
    if (!query || query.trim() === '') {
      setError('検索文字を入力してください');
      return;
    }

    if (options?.slangReading === true || options?.slangReading === 'translated') {
      const allowed = await reserveConversion(
        options.slangReading === 'translated' ? 'japanese' : 'cantonese',
        query
      );
      if (!allowed) return;
    }

    const alignTranslated = options?.slangReading === 'translated';
    if (options?.slangReading === true) {
      setSuppressLegacyReading(true);
      setSlangReadingText(query);
      setBookmarkReplay({ source: 'cantonese', query });
      setForceShowResult(true);
    } else if (alignTranslated) {
      setSuppressLegacyReading(true);
      setSlangReadingText('');
      setBookmarkReplay({ source: 'japanese', query });
      setForceShowResult(true);
    } else {
      setSuppressLegacyReading(false);
      setSlangReadingText('');
      setBookmarkReplay(null);
    }

    console.log('🔍 handleSearch開始:', { query, queryLength: query.length });

    // 入力欄からの検索は、学習モードでなくても結果パネルを表示する
    setForceShowResult(true);

    setLoading(true);
    setError(null);

    try {
      console.log('📡 API呼び出し開始: /api/process-phrase');
      const response = await fetch('/api/process-phrase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phrase: query }),
      });

      console.log('📡 APIレスポンス:', { ok: response.ok, status: response.status, statusText: response.statusText });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ APIエラー:', { status: response.status, errorText });
        let message = `検索に失敗しました (${response.status})`;
        try {
          const parsed = JSON.parse(errorText);
          if (parsed?.error && typeof parsed.error === 'string') {
            message = parsed.error;
          }
        } catch {
          // keep generic message instead of dumping raw JSON
        }
        throw new Error(message);
      }

      const data = await response.json();
      console.log('✅ APIデータ受信:', { 
        hasJyutping: !!data.jyutping, 
        hasKatakana: !!data.katakana,
        hasExample: !!data.exampleCantonese,
        translatedText: data.translatedText,
        originalText: data.originalText,
        data 
      });
      
      // 翻訳されたテキストがある場合はそれを使用、なければ元のクエリを使用
      const textForAudio = data.readingText || data.translatedText || query;
      
      // 単語音声を生成（翻訳された広東語テキストを使用）
      const audioResponse = await fetch('/api/generate-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: textForAudio,
          meaningHint: data.originalText || data.japaneseTranslation || '',
        }),
      });

      let resultData = { ...data };
      resultData.japaneseTranslation = data.japaneseTranslation ?? (data.originalText ?? null);
      
      if (audioResponse.ok) {
        const audioData = await audioResponse.json();
        resultData.audioBase64 = audioData.audioContent;
      }

      const exampleTextForAudio = data.exampleCantonese?.trim() ?? '';
      if (
        exampleTextForAudio &&
        exampleTextForAudio !== '例文生成エラーが発生しました' &&
        exampleTextForAudio.length <= 100
      ) {
        const exampleAudioResponse = await fetch('/api/generate-speech', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: exampleTextForAudio,
            meaningHint: data.originalText || data.japaneseTranslation || '',
          }),
        });

        if (exampleAudioResponse.ok) {
          const exampleAudioData = await exampleAudioResponse.json();
          resultData.exampleAudioBase64 = exampleAudioData.audioContent;
        }
      }

        setResult(resultData);
        if (alignTranslated || data.readingText) {
          setSlangReadingText(data.readingText || data.translatedText || query);
        }

        if (lastImportWasOcrRef.current) {
          setSearchQuery('');
          lastImportWasOcrRef.current = false;
        }
      
      // 長文（50文字超）の場合は粵拼・カタカナをデフォルトで非表示
      const textLength = (resultData.readingText || resultData.translatedText || query).length;
      if (textLength > 50) {
        setShowPronunciationDetails(false);
      } else {
        setShowPronunciationDetails(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'エラーが発生しました');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const interpreterOpened = useRef(false);
  useEffect(() => {
    if (interpreterOpened.current) return;
    const params = new URLSearchParams(window.location.search);
    const openTarget = params.get('open');
    if (openTarget === 'interpreter') {
      interpreterOpened.current = true;
      enterHiddenMode();
      params.delete('open');
      const next = params.toString();
      router.replace(next ? `/?${next}` : '/', { scroll: false });
      return;
    }
    if (openTarget === 'pricing') {
      if (!authChecked) return;
      interpreterOpened.current = true;
      const requestedPlan = params.get('plan') === 'lifetime' ? 'lifetime' : 'subscription';
      if (!user) {
        router.push(`/login?redirect=${encodeURIComponent(`/?open=pricing&plan=${requestedPlan}`)}`);
        return;
      }
      setIsDowngrade(false);
      setSelectedPlan(requestedPlan);
      setUpgradeNotice('発音チェックを無制限＆テストモードも使い放題にするには有料プランをお選びください。');
      setShowPricingModal(true);
      params.delete('open');
      params.delete('plan');
      const next = params.toString();
      router.replace(next ? `/?${next}` : '/', { scroll: false });
    }
  }, [router, authChecked, user]);

  const lineEntryStarted = useRef(false);
  const preserveLineEntry = useRef(false);
  useEffect(() => {
    if (lineEntryStarted.current) return;
    const params = new URLSearchParams(window.location.search);
    let q = params.get('entry') === 'line' ? (params.get('q') || '').trim().slice(0, 80) : '';
    const remembered = readRememberedLineEntry();
    if (!q && remembered) {
      q = new URL(remembered, window.location.origin).searchParams.get('q') || '';
    }
    if (!q) return;
    lineEntryStarted.current = true;
    preserveLineEntry.current = true;
    setLineGuestEntry(true);
    rememberLineEntry(q);
    setSearchQuery(q);
    void handleSearch(q, { slangReading: true });
    if (params.get('entry') !== 'line') {
      router.replace('/?entry=line&q=' + encodeURIComponent(q));
    }
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('entry') === 'line' && params.get('q')) forgetLineEntry();
  }, [user]);

  const lineLoginRedirecting = useRef(false);
  useEffect(() => {
    if (!lineGuestEntry || !authChecked || user) return;
    const sendToLogin = () => {
      if (lineLoginRedirecting.current) return;
      lineLoginRedirecting.current = true;
      const params = new URLSearchParams(window.location.search);
      const q = (params.get('q') || '').trim();
      if (q) rememberLineEntry(q);
      const next = safeLineEntryPath(window.location.pathname + window.location.search);
      if (!next) return;
      router.push('/login?redirect=' + encodeURIComponent(next));
    };
    const blockControl = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-line-guest-allow]')) return;
      if (!target.closest('button, [role="button"]')) return;
      event.preventDefault();
      event.stopPropagation();
      sendToLogin();
    };
    const blockEnter = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-line-guest-allow]')) return;
      if (!target.closest('input, textarea')) return;
      event.preventDefault();
      event.stopPropagation();
      sendToLogin();
    };
    document.addEventListener('click', blockControl, true);
    document.addEventListener('touchstart', blockControl, true);
    document.addEventListener('keydown', blockEnter, true);
    return () => {
      document.removeEventListener('click', blockControl, true);
      document.removeEventListener('touchstart', blockControl, true);
      document.removeEventListener('keydown', blockEnter, true);
    };
  }, [lineGuestEntry, authChecked, user, router]);

  const handleWordClick = async (word: Word) => {
    playHapticAndSound(); // 振動と音を再生
    // すべてのモードで押下ログを送信
    // categoryIdの取得: noteカテゴリーが選択されている場合はselectedNoteCategoryを優先
    const categoryId = selectedNoteCategory || currentCategory?.id || '';
    try { 
      const response = await fetch('/api/track-button', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ wordChinese: word.chinese, categoryId }) 
      });
      if (!response.ok) {
        console.error('ボタン押下トラッキングエラー:', response.status);
      }
    } catch (err) {
      console.error('ボタン押下トラッキング失敗:', err);
    }
    
    if (isLearningMode) {
      // 学習モード：例文も表示、音声プレイヤーを表示
      setForceShowResult(true); // 結果パネルを表示する
      setSearchQuery('');
      
      // 学習モードでは常に例文生成と音声生成を実行
      setLoading(true);
      try {
        // jyutpingとkatakanaが既に存在する場合
        if (word.jyutping && word.katakana) {
          // 例文生成と音声生成を実行
          const exampleResponse = await fetch('/api/process-phrase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phrase: word.chinese }),
          });

          let exampleData: any = {
            exampleCantonese: '',
            exampleJapanese: '',
            exampleFull: '',
          };

          if (exampleResponse.ok) {
            exampleData = await exampleResponse.json();
          }

          // 単語音声を生成
          let resultData: SearchResult = {
            jyutping: word.jyutping || '',
            katakana: word.katakana || '',
            jyutpingMulti: '',
            katakanaMulti: '',
            exampleCantonese: exampleData.exampleCantonese || '',
            exampleJapanese: exampleData.exampleJapanese || '',
            exampleFull: exampleData.exampleFull || '',
            audioBase64: undefined,
            exampleAudioBase64: undefined,
          };

          try {
            const audioResponse = await fetch('/api/generate-speech', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: word.chinese }),
            });

          if (audioResponse.ok) {
            const audioData = await audioResponse.json();
            resultData.audioBase64 = audioData.audioContent;
              console.log('✅ 学習モード: 単語音声生成成功', { word: word.chinese });
            } else {
              const errorText = await audioResponse.text();
              console.error('❌ 学習モード: 単語音声生成失敗', { status: audioResponse.status, error: errorText });
            }
          } catch (err) {
            console.error('❌ 学習モード: 単語音声生成エラー', err);
          }

          // 例文音声を生成（例文が存在する場合）
          const exampleTextForAudioLearning = resultData.exampleCantonese?.trim() ?? '';
          if (
            exampleTextForAudioLearning &&
            exampleTextForAudioLearning !== '例文生成エラーが発生しました' &&
            exampleTextForAudioLearning.length <= 100
          ) {
            try {
            const exampleAudioResponse = await fetch('/api/generate-speech', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: exampleTextForAudioLearning }),
            });

            if (exampleAudioResponse.ok) {
              const exampleAudioData = await exampleAudioResponse.json();
              resultData.exampleAudioBase64 = exampleAudioData.audioContent;
                console.log('✅ 学習モード: 例文音声生成成功', { example: resultData.exampleCantonese });
              } else {
                const errorText = await exampleAudioResponse.text();
                console.error('❌ 学習モード: 例文音声生成失敗', { status: exampleAudioResponse.status, error: errorText });
              }
            } catch (err) {
              console.error('❌ 学習モード: 例文音声生成エラー', err);
            }
          }

          setResult(resultData);
          
          // 長文（50文字超）の場合は粵拼・カタカナをデフォルトで非表示
          const textLength = word.chinese.length;
          if (textLength > 50) {
            setShowPronunciationDetails(false);
          } else {
            setShowPronunciationDetails(true);
          }
        } else {
          // jyutpingとkatakanaが存在しない場合は通常のAPI呼び出し
          await handleSearch(word.chinese);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'エラーが発生しました');
        setResult(null);
      } finally {
        setLoading(false);
      }
    } else {
      // ノーマルモード：単語のみの音声を再生、ボタンを緑色にする（1つだけ）
      // 入力欄からの結果パネルは非表示にする
      setForceShowResult(false);
      const wordId = word.chinese;
      
      // 前のボタンの緑を消して、新しいボタンだけを緑にする
      setActiveWordId(wordId);
      
      // 単語の音声のみを生成して再生
      try {
        console.log('ノーマルモード: API呼び出し開始', { 
          text: word.chinese,
          japanese: word.japanese,
          categoryId: selectedCategory
        });
        
        const audioResponse = await fetch('/api/generate-speech', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ text: word.chinese }),
        });
        
        console.log('ノーマルモード: APIレスポンス受信', { 
          ok: audioResponse.ok, 
          status: audioResponse.status,
          text: word.chinese
        });
        
        if (audioResponse.ok) {
          const audioData = await audioResponse.json();
          const audioBase64 = audioData.audioContent;
          console.log('ノーマルモード: 音声データ取得', { 
            hasAudioContent: !!audioBase64,
            audioLength: audioBase64?.length,
            text: word.chinese
          });

          if (audioBase64) {
            playNormalModeAudio(audioBase64, { logPrefix: 'ノーマルモード' });
          } else {
            console.error('ノーマルモード: 音声データが空です');
          }
        } else {
          console.error('ノーマルモード: API呼び出し失敗', { 
            status: audioResponse.status,
            statusText: audioResponse.statusText
          });
        }
      } catch (err) {
        console.error('ノーマルモード: エラー発生', err);
      }
    }
  };

  const handleTranslateAndConvert = async (query: string) => {
    if (!query || query.trim() === '') {
      setError('検索文字を入力してください');
      return;
    }

    await handleSearch(query, { slangReading: 'translated' });
  };

  const replayPhraseBookmark = async (item: PhraseBookmark) => {
    const query = item.query || item.phrase;
    setSearchQuery(query);
    playHapticAndSound();
    if (item.source === 'japanese') {
      if (greenLoading) return;
      setGreenLoading(true);
      try {
        await handleTranslateAndConvert(query);
      } finally {
        setGreenLoading(false);
      }
      return;
    }
    if (blueLoading) return;
    setBlueLoading(true);
    try {
      await handleSearch(query, { slangReading: true });
    } finally {
      setBlueLoading(false);
    }
  };

  // 音声ボタンのクリックハンドラー
  const handleToneAudioClick = async (event: Event) => {
    const target = event.target as HTMLElement;
    const button = target.closest('.tone-audio-btn') as HTMLButtonElement | null;
    if (!button) {
      console.error('トーンボタンが取得できませんでした', target);
      return;
    }

    const text = button.getAttribute('data-text');
    if (!text) return;

    const toneKey = button.getAttribute('data-tone-key');
    const activeKey = toneKey || text;

    // ハプティックフィードバック
    if ('vibrate' in navigator) {
      navigator.vibrate(10);
    }

    // クリック音
    playClickSound();

    // 押したボタンだけ見た目を切り替える（音声の流れは変えない）
    button.classList.add('is-lit');
    button.style.background = 'linear-gradient(145deg, #10b981, #059669)';
    button.style.color = 'white';

    // ボタン押下をトラッキング（pronunciationカテゴリー）
    try {
      await fetch('/api/track-button', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wordChinese: text, categoryId: 'pronunciation' })
      });
    } catch (err) {
      console.error('Failed to track tone audio click:', err);
    }

    // 音声再生
    try {
      const audioResponse = await fetch('/api/generate-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      });

      if (audioResponse.ok) {
        const audioData = await audioResponse.json();
        const audioBase64 = audioData.audioContent;
        if (audioBase64) {
          playNormalModeAudio(audioBase64, { 
            logPrefix: 'トーン音声',
            onEnded: () => {
              // 音声終了後にボタンの色をリセット
              button.style.background = '#ffffff';
              button.style.color = '#111827';
            }
          });
        } else {
          console.error('トーン音声: 音声データが空です');
          // エラー時もボタンの色をリセット
          button.style.background = '#ffffff';
          button.style.color = '#111827';
        }
      } else {
        // エラー時もボタンの色をリセット
        button.style.background = '#ffffff';
        button.style.color = '#111827';
      }
    } catch (err) {
      console.error('音声再生エラー:', err);
      // エラー時もボタンの色をリセット
      button.style.background = '#ffffff';
      button.style.color = '#111827';
    }
    // categoryIdの取得: noteカテゴリーが選択されている場合はselectedNoteCategoryを優先
    const categoryId = selectedNoteCategory || currentCategory?.id || 'pronunciation';
    try { 
      const response = await fetch('/api/track-button', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ wordChinese: text, categoryId }) 
      });
      if (!response.ok) {
        console.error('ボタン押下トラッキングエラー:', response.status);
      }
    } catch (err) {
      console.error('ボタン押下トラッキング失敗:', err);
    }
  };

  // 連続発音ボタンのクリックハンドラー
  const handleToneSequenceClick = async (e: Event) => {
    // e.targetがボタンでない場合（spanなどの子要素の場合）を考慮
    const target = e.target as HTMLElement;
    const button = target.closest('.tone-sequence-btn') as HTMLButtonElement;
    if (!button) {
      console.error('連続発音ボタンが見つかりません', target);
      return;
    }
    
    const sequence = button.getAttribute('data-sequence');
    if (!sequence) {
      console.error('連続発音ボタンにdata-sequence属性がありません', button);
      return;
    }
    
    console.log('✅ 連続発音ボタンクリック:', sequence, 'button:', button);

    // ハプティックフィードバック
    if ('vibrate' in navigator) {
      navigator.vibrate(10);
    }

    // クリック音
    playClickSound();

    // 連続発音ボタンを点灯
    if (button) {
      button.classList.add('is-lit');
      button.style.background = 'linear-gradient(145deg, #10b981, #059669)';
      button.style.color = 'white';
    }
    
    // テキスト全体を一度に送信（例: "3 9 4 0 5 2" または "7 8 6"）
    // カンマや読点、スペースを区切りとして分割し、スペースで連結
    const toneParts = sequence
      .split(/[\s,、]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    const textToSpeak = toneParts.length > 0 ? toneParts.join(' ') : sequence;
    console.log('連続発音テキスト:', textToSpeak);
    
    try {
      const audioResponse = await fetch('/api/generate-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: textToSpeak }),
      });

      if (!audioResponse.ok) {
        console.error('音声生成エラー:', audioResponse.status, await audioResponse.text());
        // エラー時はボタンの色をリセット
        if (button) {
          button.style.background = '#ffffff';
          button.style.color = '#111827';
        }
        return;
      }

      const audioData = await audioResponse.json();
      const audioBase64 = audioData.audioContent;

      if (!audioBase64) {
        console.error('音声データが空です');
        if (button) {
          button.style.background = '#ffffff';
          button.style.color = '#111827';
        }
        return;
      }

      playNormalModeAudio(audioBase64, {
        logPrefix: '連続発音',
        clearActiveOnEnd: false,
        onEnded: () => {
            if (button) {
              button.style.background = '#ffffff';
              button.style.color = '#111827';
            }
            console.log('連続発音完了');
        },
      });
    } catch (err) {
      console.error('音声再生エラー:', err);
      // エラー時はボタンの色をリセット
      if (button) {
        button.style.background = '#ffffff';
        button.style.color = '#111827';
      }
    }
  };

  // 音声ボタンのスタイル更新（activeWordIdが変わった時）
  useEffect(() => {
    if (currentCategory?.id === 'pronunciation') {
      // introContent内のボタンを探す（すべての.tone-audio-btn）
      const toneButtons = document.querySelectorAll('.tone-audio-btn');
      toneButtons.forEach((btn) => {
        const text = btn.getAttribute('data-text');
        if (!text) return;
        
        const buttonEl = btn as HTMLElement;
        if (!buttonEl.dataset.toneKey) {
          buttonEl.dataset.toneKey = `tone-${toneButtonKeyCounterRef.current++}`;
        }

        const toneKey = buttonEl.dataset.toneKey || text;

        const isActive = !isLearningMode && activeWordId === toneKey;
        if (isActive) {
          buttonEl.classList.add('is-lit');
          buttonEl.style.background = 'linear-gradient(145deg, #10b981, #059669)';
          buttonEl.style.color = 'white';
        } else {
          buttonEl.style.background = '#ffffff';
          buttonEl.style.color = '#111827';
        }
      });
      
      // 連続発音ボタンのスタイル更新は削除（handleToneSequenceClick内で直接制御）
    }
  }, [activeWordId, isLearningMode, currentCategory]);

  // 単語音声再生速度変更
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = parseFloat(playbackSpeed);
    }
  }, [playbackSpeed, result?.audioBase64]);

  // 例文音声再生速度変更
  useEffect(() => {
    if (exampleAudioRef.current) {
      exampleAudioRef.current.playbackRate = parseFloat(examplePlaybackSpeed);
    }
  }, [examplePlaybackSpeed, result?.exampleAudioBase64]);

  // ノーマルモードのボリューム変更時にGainNodeを更新
  useEffect(() => {
    if (normalModeAudioGainNodeRef.current) {
      normalModeAudioGainNodeRef.current.gain.value = normalModeAudioVolume;
    }
  }, [normalModeAudioVolume]);

  const quotaLimited = !user || membershipType === 'free';
  const quotaRemain = (used: number, limit: number) => (limit > 0 ? Math.max(0, (limit - used) / limit) : 1);
  const quotaCharRatio = membershipType === 'free' ? Math.max(0, (1000 - searchQuery.length) / 1000) : 1;
  const quotaOcrRatio = quotaRemain(ocrUsageCount, ocrUsageLimit);
  const quotaConvRatio = quotaRemain(conversionUsage.daily, CONVERSION_DAILY_LIMIT);
  const quotaTransRatio = quotaRemain(conversionUsage.chars, CONVERSION_CHAR_LIMIT);
  const quotaInterpRatio = quotaRemain(interpreterUsageCount, interpreterUsageLimit);
  const quotaAlert = quotaLimited && [quotaCharRatio, quotaOcrRatio, quotaConvRatio, quotaTransRatio, quotaInterpRatio].some((ratio) => ratio <= 0.2);
  const quotaBar = (ratio: number) => `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;

  return (
    <div 
      className={isHiddenMode ? 'interp-screen' : 'home-neon'}
      data-interp-mode={isHiddenMode ? translationLanguage : undefined}
      id="top"
      style={{ 
        margin: 0, 
        padding: 0, 
        backgroundColor: undefined, 
        minHeight: '100vh',
        position: 'relative',
        transition: 'background-color 0.5s ease-out',
        overflow: isHiddenMode ? 'hidden' : 'visible',
        overscrollBehavior: isHiddenMode ? 'none' : undefined
      }}
    >
      {/* 隠しモードUI */}
      {isHiddenMode && (
        <HiddenModeOverlay
          isMobile={isMobile}
          translationLanguage={translationLanguage}
          interpreterDirection={interpreterDirection}
          translatedTextLines={translatedTextLines}
          translatedText={translatedText}
          recognizedTextLines={recognizedTextLines}
          recognizedText={recognizedText}
          interpreterHistory={interpreterHistory}
          interimText={interimText}
          showTitle={showTitle}
          handleTitleClick={handleTitleClick}
          handleTranslationAreaClick={handleTranslationAreaClick}
          isTranslationAreaRotated={isTranslationAreaRotated}
          isTranslationAreaRotating={isTranslationAreaRotating}
          translationAreaRotationDirectionRef={translationAreaRotationDirectionRef}
          exitHiddenMode={exitHiddenMode}
          titleAudioRef={titleAudioRef}
          simultaneousModeAudioRef={simultaneousModeAudioRef}
          volumeLogoRef={volumeLogoRef}
          isRecording={isRecording}
          handleMicPress={handleMicPress}
          handleMicRelease={handleMicRelease}
          hoveredButton={hoveredButton}
          setHoveredButton={setHoveredButton}
          showHelpPopups={showHelpPopups}
          isButtonRotating={isButtonRotating}
          handleHandButtonClick={handleHandButtonClick}
          handleMuteButtonClick={handleMuteButtonClick}
          showButtons={showButtons}
          buttonsAnimated={buttonsAnimated}
          isMuted={isMuted}
          interpreterUsageCount={interpreterUsageCount}
          interpreterUsageLimit={interpreterUsageLimit}
          membershipType={membershipType}
          bookmarkedPhrases={phraseBookmarks.map((item) => item.phrase)}
          onToggleInterpreterBookmark={toggleInterpreterBookmark}
            />
      )}

      {/* 通常モードコンテンツ */}
      <div className="home-shell" style={{ 
        width: '100%', 
        maxWidth: 'none',
        margin: '0 auto',
        position: 'relative',
        zIndex: 1,
        opacity: isHiddenMode ? 0 : 1,
        transition: 'opacity 0.3s ease-out',
        pointerEvents: isHiddenMode ? 'none' : 'auto'
      }}>


        {/* メインコンテンツエリア */}
        <div className="home-flow">
          <header className="home-header">
            <div className="home-header-inner">
              <div className="home-logo">
            <div>
              <button
                type="button"
                className="home-stamp"
                aria-label="スラング式カントン語音れん"
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  return false;
                }}
                onDragStart={(e) => {
                  e.preventDefault();
                  return false;
                }}
                onClick={() => {
                  // 音が再生中は無視
                  if (isPlayingSoundRef.current) {
                    return;
                  }
                  
                  clickCountRef.current += 1;
                  
                  // クリックタイマーをリセット
                  if (clickTimerRef.current) {
                    clearTimeout(clickTimerRef.current);
                  }
                  
                  // 3回目のクリックの時だけ音を再生
                  if (clickCountRef.current === 3) {
                    // 音を再生中フラグを立てる
                    isPlayingSoundRef.current = true;
                    
                    const handleHiddenModeStart = () => {
                        enterHiddenMode();
                      };
                      
                    playClickSound({
                      onEnded: handleHiddenModeStart,
                    });
                  } else if (clickCountRef.current > 3) {
                    // 4回目以降は無視（音が再生中）
                    return;
                  } else {
                    // 1回目、2回目: 1秒以内にクリックがなければリセット
                    clickTimerRef.current = setTimeout(() => {
                      clickCountRef.current = 0;
                    }, 1000);
                  }
                }}
              >
                音
                <img
                  ref={volumeLogoRef}
                  className="home-logo-hidden"
                  src="/volume-logo-1.svg?v=1"
                  alt=""
                  aria-hidden="true"
                  draggable="false"
                />
              </button>
            </div>
                <span>
                  <b>スラング式カントン語音れん</b>
                  <span className="home-logo-sub">SLANG CANTONESE · OTO REN</span>
                </span>
              </div>
              <div className="home-tools">
                <button
                  type="button"
                  className="home-tool"
                  aria-haspopup="dialog"
                  aria-expanded={showQuota}
                  onClick={() => setShowQuota((open) => !open)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4.5 15a8 8 0 1 1 15 0"/><path d="M12 15l4.2-4.2"/><path d="M2.5 15h2"/><path d="M19.5 15h2"/><path d="M12 4.5v2"/></svg>
                  残量
                  {quotaAlert && <span className="home-quota-badge" aria-hidden="true">!</span>}
                </button>
                <button
                  type="button"
                  className="home-burger"
                  data-account-menu-button
                  aria-haspopup="dialog"
                  aria-expanded={showAccountMenu}
                  aria-label={showAccountMenu ? 'アカウントと設定を閉じる' : 'アカウントと設定を開く'}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowAccountMenu((open) => !open);
                  }}
                >
                  <span className="lines" aria-hidden="true"><i /><i /><i /></span>
                </button>
              </div>
              <nav className="home-nav" aria-label="メインメニュー">
                <button type="button" onClick={() => router.push('/quiz')}>クイズ</button>
                <button type="button" onClick={() => document.getElementById('dict')?.scrollIntoView({ behavior: 'smooth' })}>辞書</button>
                <button type="button" onClick={() => {
                  playHapticAndSound();
                  setSelectedCategory('pronunciation');
                  setSelectedNoteCategory(null);
                  setShowNoteSubCategories(false);
                  window.setTimeout(() => document.getElementById('tones')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
                }}>六声</button>
                <button type="button" onClick={() => router.push('/pronunciation')}>発音チェック</button>
                <button type="button" onClick={() => {
                  playHapticAndSound();
                  setSelectedCategory('cha_chaan_teng');
                  setSelectedNoteCategory(null);
                  setShowNoteSubCategories(false);
                  document.getElementById('food')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}>茶餐廳</button>
                <button type="button" onClick={() => {
                  playHapticAndSound();
                  enterHiddenMode();
                }}>同時通訳</button>
                <button type="button" onClick={() => {
                  if (membershipType === 'lifetime') {
                    setShowAccountMenu(true);
                    return;
                  }
                  const nextPlan = membershipType === 'subscription' ? 'lifetime' : 'subscription';
                  void handleMembershipChange(nextPlan);
                }}>料金</button>
                <button type="button" onClick={() => {
                  if (user) setShowAccountMenu((open) => !open);
                  else router.push('/login');
                }}>ログイン</button>
              </nav>
            </div>
            {showQuota && (
              <>
                <div className="home-quota-backdrop" onClick={() => setShowQuota(false)} />
                <div className="home-quota-pop" role="dialog" aria-label="使用枠の残量">
                  <div className="home-quota-head">
                    <h3>使用枠の残量</h3>
                    <button type="button" className="home-quota-close" aria-label="残量を閉じる" onClick={() => setShowQuota(false)}>×</button>
                  </div>
                  {[
                    {
                      label: '入力可能文字数',
                      value: membershipType === 'free' ? `${searchQuery.length} / 1,000文字` : '無制限',
                      ratio: quotaCharRatio,
                      low: quotaLimited && quotaCharRatio > 0 && quotaCharRatio <= 0.2,
                      over: quotaLimited && quotaCharRatio <= 0,
                    },
                    {
                      label: 'OCR使用回数',
                      value: quotaLimited ? `${ocrUsageCount} / ${ocrUsageLimit}回` : '無制限',
                      ratio: quotaOcrRatio,
                      low: quotaLimited && quotaOcrRatio > 0 && quotaOcrRatio <= 0.2,
                      over: quotaLimited && ocrUsageCount >= ocrUsageLimit,
                    },
                    {
                      label: '変換',
                      value: quotaLimited ? `${conversionUsage.daily} / ${CONVERSION_DAILY_LIMIT}回` : '無制限',
                      ratio: quotaConvRatio,
                      low: quotaLimited && quotaConvRatio > 0 && quotaConvRatio <= 0.2,
                      over: quotaLimited && conversionUsage.daily >= CONVERSION_DAILY_LIMIT,
                    },
                    {
                      label: '翻訳',
                      value: quotaLimited ? `${conversionUsage.chars.toLocaleString()} / ${CONVERSION_CHAR_LIMIT.toLocaleString()}文字` : '無制限',
                      ratio: quotaTransRatio,
                      low: quotaLimited && quotaTransRatio > 0 && quotaTransRatio <= 0.2,
                      over: quotaLimited && conversionUsage.chars >= CONVERSION_CHAR_LIMIT,
                    },
                    {
                      label: '同時通訳',
                      value: quotaLimited ? `${interpreterUsageCount} / ${interpreterUsageLimit}回` : '無制限',
                      ratio: quotaInterpRatio,
                      low: quotaLimited && quotaInterpRatio > 0 && quotaInterpRatio <= 0.2,
                      over: quotaLimited && interpreterUsageCount >= interpreterUsageLimit,
                    },
                  ].map((row) => (
                    <div key={row.label} className={row.low || row.over ? 'home-quota-row low' : 'home-quota-row'}>
                      <div className="qr-top">
                        <span className="qr-label">{row.label}{(row.low || row.over) && <span className="qr-badge" aria-hidden="true">!</span>}</span>
                        <span className="qr-val">{row.value}</span>
                      </div>
                      <div className="qr-bar"><i style={{ width: quotaLimited ? quotaBar(row.ratio) : '100%' }} /></div>
                      {row.over && <p className="qr-note">上限に達しています</p>}
                      {row.low && <p className="qr-note">残りが少なくなっています</p>}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="home-quota-plan"
                    onClick={() => {
                      setShowQuota(false);
                      if (membershipType === 'lifetime') {
                        setShowAccountMenu(true);
                        return;
                      }
                      const nextPlan = membershipType === 'subscription' ? 'lifetime' : 'subscription';
                      void handleMembershipChange(nextPlan);
                    }}
                  >
                    プランを見る →
                  </button>
                </div>
              </>
            )}
          </header>

          <section className="slot-hero" aria-label="はじめに">
            <p className="home-kicker" lang="zh-Hant">廣東話 · 聽得明 · 講得出</p>
            <p className="home-badge">勉強なしで、今日から使える <i>ONE TAP</i></p>
            <h1 className="home-hero-title">押すだけ。<br /><span className="hl">すぐ話せる</span><span className="tc">廣東話</span>。</h1>
            <p className="home-lead">覚えなくて大丈夫。言葉を選んで、<strong>赤いボタンを押すだけ</strong>。発音がそのまま聞けて、カタカナを見ながら真似すればもう言えています。粵拼が読めなくても、スマホ片手にその場で使える辞書です。</p>
            <GeoHomeDefinition />
          </section>

          {lineGuestEntry && authChecked && !user && (
            <div className="slot-line" style={{
              margin: isMobile ? '0 1rem 1rem' : '0 1.5rem 1.25rem',
              padding: '0.85rem 1rem',
              border: '1px solid #d1d5db',
              borderRadius: '8px',
              background: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}>
              <div style={{ flex: '1 1 auto', color: '#111827', fontSize: isMobile ? '0.875rem' : '1rem', fontWeight: 600, lineHeight: 1.5 }}>
                カントン語音れんに登録しますと検索ワードの音声再生やブックマーク保存できます、是非ご登録お願いします
              </div>
              <button
                type="button"
                data-line-guest-allow=""
                onClick={openLineRegistration}
                style={{
                  flexShrink: 0,
                  minHeight: '44px',
                  padding: '0 16px',
                  border: 'none',
                  borderRadius: '16px',
                  background: 'linear-gradient(145deg, #6366f1, #4f46e5)',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                  touchAction: 'manipulation',
                }}
              >
                登録する
              </button>
            </div>
          )}

          <div id="dict" className="slot-dict home-dict-start">
            <div className="home-sec-kicker">DICTIONARY</div>
            <h2 className="home-sec-title"><span className="num">01</span>辞書 — タップして、押して、言う</h2>
            <p className="home-sec-lead">カテゴリを選ぶか、言葉を探す。カードをタップすると発音が聞けます。右にスライドするとジャンルが続きます。</p>
          </div>

          <section id="food" className="slot-food" aria-labelledby="food-title">
            <div className="home-food">
              <div className="k">CHA CHAAN TENG — 茶餐廳</div>
              <h2 id="food-title">注文も、押せば言える。</h2>
              <p>メニューの前で止まらなくて大丈夫。赤いボタンの代わりに、白いボタンを押せば発音が流れます。</p>
              {[
                { hanzi: '凍檸茶，少甜。', jyut: 'dung3 ning4 caa4, siu2 tim4.', ja: 'アイスレモンティー、甘さ控えめで。', speak: '凍檸茶，少甜' },
                { hanzi: '唔該，埋單！', jyut: 'm4 goi1, maai4 daan1!', ja: 'すみません、お会計お願いします！', speak: '唔該，埋單' },
              ].map((phrase) => (
                <div className="home-phrase" key={phrase.speak}>
                  <div className="p-hanzi" lang="zh-Hant">{phrase.hanzi}</div>
                  <div className="p-jyut">{phrase.jyut}</div>
                  <div className="p-ja">{phrase.ja}</div>
                  <button
                    type="button"
                    className="home-play"
                    onClick={() => { void handleSearch(phrase.speak, { slangReading: true }); }}
                  >
                    押して聞く
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="home-food-more"
                onClick={() => {
                  playHapticAndSound();
                  setSelectedCategory('cha_chaan_teng');
                  setSelectedNoteCategory(null);
                  setShowNoteSubCategories(false);
                  document.getElementById('dict-cats')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  window.setTimeout(() => {
                    const track = categoryScrollRef.current;
                    const active = track?.querySelector('button[data-active="true"]');
                    if (!track || !(active instanceof HTMLElement)) return;
                    const left = active.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft - (track.clientWidth - active.offsetWidth) / 2;
                    track.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
                  }, 80);
                }}
              >
                茶餐廳の言葉を辞書で見る
              </button>
            </div>
          </section>

          <div id="dict-cats" className="home-cat-head slot-dict">
            <div>
              <h3 className="home-cat-title">カテゴリー選択</h3>
              <p className="home-cat-sub">右にスライドすると色んなジャンルがあります</p>
            </div>
            {(() => {
              const count = currentWords.length > 0
                ? currentWords.length
                : (currentCategory?.practiceGroups?.reduce((sum, group) => sum + (group.words?.length || 0), 0) ?? 0);
              if (!count) return null;
              return <span className="home-cat-badge" aria-label="今表示中のカテゴリーの単語数">全{count}語</span>;
            })()}
          </div>

          {/* 横スクロール可能なカテゴリーバー */}
          <div className="home-cat-slider home-tabs slot-dict">
            <button
              type="button"
              className="home-cat-nav"
              aria-label="前のカテゴリー"
              aria-disabled={showLeftArrow ? 'false' : 'true'}
              onClick={() => scrollCategoryBar(-1)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <div className="home-cat-viewport">
            <div 
              ref={categoryScrollRef}
              className="home-cat-track"
              onScroll={handleCategoryScroll}
            >
              <style dangerouslySetInnerHTML={{
                __html: `
                  div::-webkit-scrollbar {
                    display: none;
                  }
                `
              }} />
              <div className="home-cat-row" style={{ 
                paddingTop: '0.85rem',
                paddingBottom: '0.85rem'
              }}>
                {/* 「発音表記について」カテゴリーボタン（最初に表示） */}
                {categories.find(c => c.id === 'pronunciation') && (
                  <button
                    key="pronunciation"
                    data-active={selectedCategory === 'pronunciation' ? 'true' : 'false'}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      playHapticAndSound();
                      setSelectedCategory('pronunciation');
                      setSelectedNoteCategory(null); // Noteカテゴリーを解除
                      setShowNoteSubCategories(false); // Noteサブカテゴリーを閉じる
                    }}
                    style={{
                      padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                      fontSize: isMobile ? '0.875rem' : '1rem',
                      fontWeight: '600',
                      borderRadius: '16px',
                      background: selectedCategory === 'pronunciation' 
                        ? 'linear-gradient(145deg, #6366f1, #4f46e5)' 
                        : 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                      color: selectedCategory === 'pronunciation' ? 'white' : '#1d1d1f',
                      border: 'none',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                      boxShadow: selectedCategory === 'pronunciation' 
                        ? '0 4px 12px rgba(99,102,241,0.4), inset 0 1px 0 rgba(255,255,255,0.2)' 
                        : '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)',
                      transform: 'scale(1)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                      if (selectedCategory === 'pronunciation') {
                        e.currentTarget.style.boxShadow = '0 6px 16px rgba(99,102,241,0.5), inset 0 1px 0 rgba(255,255,255,0.2)';
                      } else {
                        e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'scale(1)';
                      if (selectedCategory === 'pronunciation') {
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(99,102,241,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                      } else {
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)';
                      }
                    }}
                    onMouseDown={(e) => {
                      e.currentTarget.style.transform = 'scale(0.98)';
                    }}
                    onMouseUp={(e) => {
                      e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                    }}
                  >
                    発音表記について
                  </button>
                )}

                <button
                  data-active={selectedCategory === 'phrase-bookmarks' ? 'true' : 'false'}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    playHapticAndSound();
                    setSelectedCategory('phrase-bookmarks');
                    setSelectedNoteCategory(null);
                    setShowNoteSubCategories(false);
                  }}
                  style={{
                    padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                    fontSize: isMobile ? '0.875rem' : '1rem',
                    fontWeight: '600',
                    borderRadius: '12px',
                    border: 'none',
                    background: selectedCategory === 'phrase-bookmarks'
                      ? 'linear-gradient(145deg, #f5c518, #d4a017)'
                      : 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                    color: selectedCategory === 'phrase-bookmarks' ? '#1d1d1f' : '#1d1d1f',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    boxShadow: selectedCategory === 'phrase-bookmarks'
                      ? '0 4px 12px rgba(245, 197, 24, 0.35), inset 0 1px 0 rgba(255,255,255,0.4)'
                      : '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)',
                    transition: 'all 0.2s',
                    touchAction: 'manipulation',
                  }}
                >
                  🔖 ブックマーク
                </button>

                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    playHapticAndSound();
                    enterHiddenMode();
                  }}
                  style={{
                    padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                    fontSize: isMobile ? '0.875rem' : '1rem',
                    fontWeight: '600',
                    borderRadius: '16px',
                    background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                    color: '#1d1d1f',
                    border: 'none',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)',
                    transform: 'scale(1)',
                    touchAction: 'manipulation',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'scale(1)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)';
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.transform = 'scale(0.98)';
                  }}
                  onMouseUp={(e) => {
                    e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                  }}
                >
                  同時通訳🇯🇵→🇭🇰
                </button>
                
                {/* お気に入りボタン */}
                <button
                  data-active={selectedCategory === 'favorites' ? 'true' : 'false'}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    playHapticAndSound();
                    setSelectedCategory('favorites');
                    setSelectedNoteCategory(null); // Noteカテゴリーを解除
                    setShowNoteSubCategories(false); // Noteサブカテゴリーを閉じる
                  }}
                  style={{
                    padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                    fontSize: isMobile ? '0.875rem' : '1rem',
                    fontWeight: '600',
                    borderRadius: '16px',
                    background: selectedCategory === 'favorites'
                      ? 'linear-gradient(145deg, #f59e0b, #d97706)'
                      : 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                    color: selectedCategory === 'favorites' ? 'white' : '#1d1d1f',
                    border: 'none',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: selectedCategory === 'favorites'
                      ? '0 4px 12px rgba(245,158,11,0.4), inset 0 1px 0 rgba(255,255,255,0.2)'
                      : '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)',
                    transform: 'scale(1)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'scale(1)';
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.transform = 'scale(0.98)';
                  }}
                  onMouseUp={(e) => {
                    e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                  }}
                >
                  ⭐️ お気に入り
                </button>
                
                {/* noteフレーズボタン */}
                <button
                  data-active={showNoteSubCategories ? 'true' : 'false'}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    playHapticAndSound();
                    // Noteサブカテゴリーの表示を切り替え
                    setShowNoteSubCategories(!showNoteSubCategories);
                    // 他のカテゴリーを選択解除（必要に応じて）
                    if (!showNoteSubCategories) {
                      setSelectedCategory(null);
                      setCurrentCategory(null);
                      setCurrentWords([]);
                    }
                  }}
                  style={{
                    padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                    fontSize: isMobile ? '0.875rem' : '1rem',
                    fontWeight: '600',
                    borderRadius: '16px',
                    background: showNoteSubCategories
                      ? 'linear-gradient(145deg, #3b82f6, #2563eb)'
                      : 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                    color: showNoteSubCategories ? 'white' : '#1d1d1f',
                    border: 'none',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: showNoteSubCategories
                      ? '0 4px 12px rgba(59,130,246,0.4), inset 0 1px 0 rgba(255,255,255,0.2)'
                      : '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)',
                    transform: 'scale(1)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                    if (showNoteSubCategories) {
                      e.currentTarget.style.boxShadow = '0 6px 16px rgba(59,130,246,0.5), inset 0 1px 0 rgba(255,255,255,0.2)';
                    } else {
                      e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'scale(1)';
                    if (showNoteSubCategories) {
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(59,130,246,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                    } else {
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)';
                    }
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.transform = 'scale(0.98)';
                  }}
                  onMouseUp={(e) => {
                    e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                  }}
                >
                  📝 noteフレーズ
                </button>

                {/* カテゴリーボタン（発音表記についてとNoteカテゴリーを除く） */}
                {categories.filter(c => c.id !== 'pronunciation' && !c.id.startsWith('note_')).map((category) => {
                  return (
                    <button
                      key={category.id}
                      data-active={selectedCategory === category.id ? 'true' : 'false'}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        playHapticAndSound();
                        setSelectedCategory(category.id);
                        setSelectedNoteCategory(null); // Noteカテゴリーを解除
                        setShowNoteSubCategories(false); // Noteサブカテゴリーを閉じる
                      }}
                      style={{
                        padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                        fontSize: isMobile ? '0.875rem' : '1rem',
                        fontWeight: '600',
                        borderRadius: '16px',
                        background: selectedCategory === category.id 
                          ? 'linear-gradient(145deg, #6366f1, #4f46e5)' 
                          : 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                        color: selectedCategory === category.id ? 'white' : '#1d1d1f',
                        border: 'none',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: selectedCategory === category.id 
                          ? '0 4px 12px rgba(99,102,241,0.4), inset 0 1px 0 rgba(255,255,255,0.2)'
                          : '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)',
                        transform: 'scale(1)'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                        if (selectedCategory === category.id) {
                          e.currentTarget.style.boxShadow = '0 6px 16px rgba(99,102,241,0.5), inset 0 1px 0 rgba(255,255,255,0.2)';
                        } else {
                          e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'scale(1)';
                        if (selectedCategory === category.id) {
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(99,102,241,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                        } else {
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)';
                        }
                      }}
                      onMouseDown={(e) => {
                        e.currentTarget.style.transform = 'scale(0.98)';
                      }}
                      onMouseUp={(e) => {
                        e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                      }}
                    >
                      {category.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="home-cat-fade" aria-hidden="true">
              <span className="home-cat-fade-chev">
                <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
              </span>
            </div>
            </div>
            <button
              type="button"
              className="home-cat-nav"
              aria-label="次のカテゴリー"
              aria-disabled={showRightArrow ? 'false' : 'true'}
              onClick={() => scrollCategoryBar(1)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
            
            {/* Noteサブカテゴリーバー（フロート形式） */}
            {showNoteSubCategories && (
              <div 
                onClick={(e) => {
                  // 外側をクリックした場合はサブカテゴリーバーを閉じる
                  if (e.target === e.currentTarget) {
                    setShowNoteSubCategories(false);
                  }
                }}
                style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: '0.5rem',
                padding: isMobile ? '0 1rem' : '0 1.5rem',
                zIndex: 100,
                background: 'white',
                borderRadius: '16px',
                boxShadow: '0 8px 24px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.08)',
                border: '1px solid rgba(0,0,0,0.06)'
              }}>
                <div 
                  onClick={(e) => e.stopPropagation()}
                  style={{
                  padding: isMobile ? '0.75rem 0' : '1rem 0',
                  position: 'relative'
                }}>
                  <div 
                    ref={noteSubCategoryScrollRef}
                    className="home-cat-track"
                    data-can-left={showNoteSubLeftArrow ? 'true' : 'false'}
                    data-can-right={showNoteSubRightArrow ? 'true' : 'false'}
                    onScroll={() => {
                      if (noteSubCategoryScrollRef.current) {
                        const { scrollLeft, scrollWidth, clientWidth } = noteSubCategoryScrollRef.current;
                        setShowNoteSubLeftArrow(scrollLeft > 0);
                        setShowNoteSubRightArrow(scrollLeft < scrollWidth - clientWidth - 5);
                      }
                    }}
                  >
                    <style dangerouslySetInnerHTML={{
                      __html: `
                        div::-webkit-scrollbar {
                          display: none;
                        }
                      `
                    }} />
                    <div style={{ 
                      display: 'inline-flex',
                      gap: isMobile ? '0.5rem' : '0.75rem',
                      paddingBottom: '0.25rem'
                    }}>
                      {/* Note記事のサブカテゴリーボタン */}
                      {(noteCategoriesData as Category[]).map((noteCategory) => {
                        // 会員種別による表示制限
                        const isPremium = membershipType === 'subscription' || membershipType === 'lifetime';
                        const isFree = membershipType === 'free';
                        
                        // ブロンズ会員は部分的に表示（最初の記事のみ、または制限付き）
                        if (isFree && noteCategory.id !== 'note_na050a2a8ccfc') {
                          return null; // ブロンズ会員は最初の記事のみ表示
                        }
                        
                        const isSelected = selectedNoteCategory === noteCategory.id;
                        const noteUrl = (noteCategory as any).noteUrl;
                        
                        return (
                          <button
                            key={noteCategory.id}
                            data-active={isSelected ? 'true' : 'false'}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              playHapticAndSound();
                              setSelectedNoteCategory(noteCategory.id);
                              setSelectedCategory(null); // 通常カテゴリーを解除
                              setCurrentCategory(noteCategory);
                              setCurrentWords(noteCategory.words || []);
                              setShowNoteSubCategories(false); // サブカテゴリーバーを閉じる
                            }}
                            style={{
                              padding: isMobile ? '0.75rem 1.25rem' : '1rem 1.5rem',
                              fontSize: isMobile ? '0.875rem' : '1rem',
                              fontWeight: '600',
                              borderRadius: '16px',
                              background: isSelected
                                ? 'linear-gradient(145deg, #3b82f6, #2563eb)'
                                : 'linear-gradient(145deg, #f0f9ff, #e0f2fe)',
                              color: isSelected ? 'white' : '#1e40af',
                              border: isSelected ? 'none' : '1px solid rgba(59,130,246,0.2)',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                              boxShadow: isSelected
                                ? '0 4px 12px rgba(59,130,246,0.4), inset 0 1px 0 rgba(255,255,255,0.2)'
                                : '0 2px 8px rgba(59,130,246,0.15), inset 0 1px 0 rgba(255,255,255,0.9)',
                              transform: 'scale(1)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              position: 'relative'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                              if (isSelected) {
                                e.currentTarget.style.boxShadow = '0 6px 16px rgba(59,130,246,0.5), inset 0 1px 0 rgba(255,255,255,0.2)';
                              } else {
                                e.currentTarget.style.boxShadow = '0 4px 12px rgba(59,130,246,0.25), inset 0 1px 0 rgba(255,255,255,0.9)';
                              }
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.transform = 'scale(1)';
                              if (isSelected) {
                                e.currentTarget.style.boxShadow = '0 4px 12px rgba(59,130,246,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                              } else {
                                e.currentTarget.style.boxShadow = '0 2px 8px rgba(59,130,246,0.15), inset 0 1px 0 rgba(255,255,255,0.9)';
                              }
                            }}
                            onMouseDown={(e) => {
                              e.currentTarget.style.transform = 'scale(0.98)';
                            }}
                            onMouseUp={(e) => {
                              e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)';
                            }}
                          >
                            <span>{noteCategory.name}</span>
                            {noteUrl && (
                              <a
                                href={noteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '18px',
                                  height: '18px',
                                  borderRadius: '4px',
                                  backgroundColor: isSelected 
                                    ? 'rgba(255,255,255,0.2)' 
                                    : 'rgba(59,130,246,0.1)',
                                  color: isSelected ? 'white' : '#3b82f6',
                                  textDecoration: 'none',
                                  fontSize: '12px',
                                  transition: 'all 0.2s',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = isSelected 
                                    ? 'rgba(255,255,255,0.3)' 
                                    : 'rgba(59,130,246,0.2)';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = isSelected 
                                    ? 'rgba(255,255,255,0.2)' 
                                    : 'rgba(59,130,246,0.1)';
                                }}
                                title="Note記事を開く"
                              >
                                ↗
                              </a>
                            )}
                            {isFree && noteCategory.id === 'note_na050a2a8ccfc' && (
                              <span style={{
                                fontSize: '0.7rem',
                                padding: '0.125rem 0.375rem',
                                borderRadius: '4px',
                                background: 'rgba(205,127,50,0.1)',
                                color: '#cd7f32',
                                fontWeight: '500'
                              }}>
                                無料
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="home-cat-fade is-panel" aria-hidden="true">
                    <span className="home-cat-fade-chev">
                      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
                    </span>
                  </div>
                </div>
              </div>
            )}
        </div>

          

          {/* アカウント／設定パネル（右上） */}
          {showAccountMenu && (
            <div className="home-acct-backdrop" onClick={() => setShowAccountMenu(false)} />
          )}
          <div className="home-account-slot" style={{ position: 'fixed', top: 68, right: isMobile ? 12 : 20, zIndex: 60, pointerEvents: showAccountMenu ? 'auto' : 'none' }}>
            {showAccountMenu && (
              <div
                data-account-menu
                className="home-acct"
                role="dialog"
                aria-label="アカウントと設定"
                style={{
                position: 'relative',
                width: isMobile ? 'calc(100vw - 24px)' : 400,
                maxWidth: 'calc(100vw - 24px)',
                background: '#1c201d',
                border: '1px solid rgba(244,239,230,0.18)',
                borderRadius: 18,
                boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
                overflow: 'hidden',
                maxHeight: '90vh',
                overflowY: 'auto'
              }}>
                <div className="home-acct-head" style={{ padding: '12px 14px', borderBottom: '1px solid rgba(244,239,230,0.13)' }}>
                  <div>
                    <div className="home-acct-kicker" style={{ fontSize: 12, color: '#c2bbae' }}>サインイン中</div>
                    <div style={{ fontSize: 17, fontWeight: 900, color: '#f4efe6', wordBreak: 'break-all' }}>{user?.email || 'ゲスト'}</div>
                  </div>
                  <button type="button" className="home-acct-close" aria-label="アカウントと設定を閉じる" onClick={() => setShowAccountMenu(false)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
                  </button>
                </div>
                <div style={{ padding: '10px 14px', display: 'grid', gap: 10 }}>
                  {/* 会員種別 */}
                  <div>
                    <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>会員種別</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {/* ブロンズ会員 */}
                      <button
                        className="acct-tier"
                        data-tier="bronze"
                        aria-pressed={membershipType === 'free'}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('ブロンズ会員ボタンクリック（アカウントメニュー）');
                          handleMembershipChange('free');
                        }}
                        onTouchStart={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('ブロンズ会員ボタンタッチ（アカウントメニュー）');
                          handleMembershipChange('free');
                        }}
                        style={{
                          flex: 1,
                          padding: '8px 4px',
                          borderRadius: 8,
                          border: 'none',
                          background: membershipType === 'free' 
                            ? 'linear-gradient(145deg, #d4a574 0%, #cd7f32 50%, #a85f1f 100%)' 
                            : 'linear-gradient(145deg, #f3f4f6 0%, #e5e7eb 100%)',
                          cursor: membershipType === 'free' ? 'default' : 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          transition: 'all 0.2s',
                          boxShadow: membershipType === 'free' 
                            ? '0 4px 12px rgba(205,127,50,0.3)' 
                            : '0 1px 3px rgba(0,0,0,0.1)',
                          transform: membershipType === 'free' ? 'scale(1.02)' : 'scale(1)',
                          touchAction: 'manipulation',
                          WebkitTapHighlightColor: 'transparent'
                        }}
                      >
                        <span style={{ fontSize: '1.25rem' }}>
                          {getMembershipIcon('free')}
                        </span>
                        <span style={{
                          fontSize: '10px',
                          fontWeight: '700',
                          color: membershipType === 'free' ? '#ffffff' : '#6b7280',
                          textShadow: membershipType === 'free' ? '0 1px 2px rgba(0,0,0,0.3)' : 'none'
                        }}>
                          {getMembershipLabel('free')}
                        </span>
                      </button>

                      {/* シルバー会員 */}
                      <button
                        className="acct-tier"
                        data-tier="silver"
                        aria-pressed={membershipType === 'subscription'}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('シルバー会員ボタンクリック');
                          handleMembershipChange('subscription');
                        }}
                        onTouchStart={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('シルバー会員ボタンタッチ');
                          handleMembershipChange('subscription');
                        }}
                        style={{
                          flex: 1,
                          padding: '8px 4px',
                          borderRadius: 8,
                          border: 'none',
                          background: membershipType === 'subscription' 
                            ? 'linear-gradient(145deg, #e8e8e8 0%, #c0c0c0 50%, #a8a8a8 100%)' 
                            : 'linear-gradient(145deg, #f3f4f6 0%, #e5e7eb 100%)',
                          cursor: membershipType === 'subscription' ? 'default' : 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          transition: 'all 0.2s',
                          boxShadow: membershipType === 'subscription' 
                            ? '0 4px 12px rgba(192,192,192,0.3)' 
                            : '0 1px 3px rgba(0,0,0,0.1)',
                          transform: membershipType === 'subscription' ? 'scale(1.02)' : 'scale(1)',
                          touchAction: 'manipulation',
                          WebkitTapHighlightColor: 'transparent'
                        }}
                      >
                        <span style={{ fontSize: '1.25rem' }}>
                          {getMembershipIcon('subscription')}
                        </span>
                        <span style={{
                          fontSize: '10px',
                          fontWeight: '700',
                          color: membershipType === 'subscription' ? '#1f2937' : '#6b7280',
                          textShadow: membershipType === 'subscription' ? '0 1px 2px rgba(255,255,255,0.5)' : 'none'
                        }}>
                          {getMembershipLabel('subscription')}
                        </span>
                      </button>

                      {/* ゴールド会員 */}
                      <button
                        className="acct-tier"
                        data-tier="gold"
                        aria-pressed={membershipType === 'lifetime'}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('ゴールド会員ボタンクリック');
                          handleMembershipChange('lifetime');
                        }}
                        onTouchStart={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('ゴールド会員ボタンタッチ');
                          handleMembershipChange('lifetime');
                        }}
                        style={{
                          flex: 1,
                          padding: '8px 4px',
                          borderRadius: 8,
                          border: 'none',
                          background: membershipType === 'lifetime' 
                            ? 'linear-gradient(145deg, #ffe066 0%, #ffd700 50%, #ffb700 100%)' 
                            : 'linear-gradient(145deg, #f3f4f6 0%, #e5e7eb 100%)',
                          cursor: membershipType === 'lifetime' ? 'default' : 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          transition: 'all 0.2s',
                          boxShadow: membershipType === 'lifetime' 
                            ? '0 4px 12px rgba(255,215,0,0.4)' 
                            : '0 1px 3px rgba(0,0,0,0.1)',
                          transform: membershipType === 'lifetime' ? 'scale(1.02)' : 'scale(1)',
                          touchAction: 'manipulation',
                          WebkitTapHighlightColor: 'transparent'
                        }}
                      >
                        <span style={{ fontSize: '1.25rem' }}>
                          {getMembershipIcon('lifetime')}
                        </span>
                        <span style={{
                          fontSize: '10px',
                          fontWeight: '700',
                          color: membershipType === 'lifetime' ? '#1f2937' : '#6b7280',
                          textShadow: membershipType === 'lifetime' ? '0 1px 2px rgba(255,255,255,0.5)' : 'none'
                        }}>
                          {getMembershipLabel('lifetime')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* パワーアップボタン（ゴールド会員以外のみ表示） */}
                  {membershipType !== 'lifetime' && (
                    <button
                      className="acct-upgrade"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.log('パワーアップボタンクリック');
                        // 現在のプランより上位のプランを選択
                        const nextPlan = membershipType === 'free' ? 'subscription' : 'lifetime';
                        handleMembershipChange(nextPlan);
                        setShowAccountMenu(false);
                      }}
                      onTouchStart={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.log('パワーアップボタンタッチ');
                        // 現在のプランより上位のプランを選択
                        const nextPlan = membershipType === 'free' ? 'subscription' : 'lifetime';
                        handleMembershipChange(nextPlan);
                        setShowAccountMenu(false);
                      }}
                      style={{
                        height: 36,
                        borderRadius: 8,
                        background: 'linear-gradient(145deg, #6366f1, #4f46e5)',
                        color: 'white',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: 13,
                        touchAction: 'manipulation',
                        WebkitTapHighlightColor: 'transparent'
                      }}
                    >
                      {membershipType === 'free' ? 'シルバーにアップグレード' : 'ゴールドにアップグレード'}
                    </button>
                  )}

                  {/* 現在のプラン表示（ゴールド会員の場合） */}
                  {membershipType === 'lifetime' && (
                    <div style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'linear-gradient(145deg, #ffe066 0%, #ffd700 50%, #ffb700 100%)',
                      textAlign: 'center',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#1f2937'
                    }}>
                      🏆 ゴールド会員（最高プラン）
                    </div>
                  )}

                  <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                  <div style={{ fontSize: 12, color: '#6b7280' }}>一般</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <div style={{ color: '#374151' }}>あなたの言語</div>
                    <div style={{ marginLeft: 'auto', color: '#111827', fontWeight: 600 }}>日本語</div>
                  </div>
                  <button
                    className={isClickSoundEnabled ? 'acct-toggle is-on' : 'acct-toggle is-off'}
                    aria-pressed={isClickSoundEnabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleClickSound();
                    }}
                    style={{ 
                      height: 36, 
                      borderRadius: 8, 
                      border: '1px solid #e5e7eb', 
                      background: isClickSoundEnabled ? '#f0fdf4' : '#f9fafb', 
                      cursor: 'pointer', 
                      fontWeight: 600,
                      fontSize: 13,
                      color: '#374151',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      touchAction: 'manipulation',
                      WebkitTapHighlightColor: 'transparent'
                    }}
                  >
                    {isClickSoundEnabled ? '🔊 クリック音オン' : '🔇 クリック音オフ'}
                  </button>
                  <button
                    className={!isLearningMode ? 'acct-toggle is-on' : 'acct-toggle is-off'}
                    aria-pressed={!isLearningMode}
                    onClick={() => toggleLearningMode()}
                    style={{ 
                      height: 36, 
                      borderRadius: 8, 
                      border: '1px solid #e5e7eb', 
                      background: isLearningMode ? '#eff6ff' : '#f9fafb', 
                      cursor: 'pointer', 
                      fontWeight: 600,
                      fontSize: 13,
                      color: '#374151',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6
                    }}
                  >
                    {isLearningMode ? '📚 学習モード' : '🎵 ノーマルモード'}
                  </button>

                  <div className="home-acct-sec">
                    <div className="home-acct-kicker">配色</div>
                    <div className="theme-grid" role="group" aria-label="配色テーマを選ぶ">
                      <button type="button" className="theme-btn" aria-pressed={colorTheme === 'dark'} onClick={() => applyColorTheme('dark')}>
                        <span className="th-swatch dark" aria-hidden="true" />
                        <span className="th-name">ダーク</span>
                        <span className="th-state">{colorTheme === 'dark' ? '選択中' : '選ぶ'}</span>
                      </button>
                      <button type="button" className="theme-btn" aria-pressed={colorTheme === 'light'} onClick={() => applyColorTheme('light')}>
                        <span className="th-swatch light" aria-hidden="true" />
                        <span className="th-name">ライト</span>
                        <span className="th-state">{colorTheme === 'light' ? '選択中' : '選ぶ'}</span>
                      </button>
                    </div>
                  </div>

                  <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                  {/* デフォルトカテゴリー設定 */}
                  <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 4 }}>デフォルトで表示するカテゴリー</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <div style={{ color: '#374151', flex: 1 }}>
                      {categories.find(c => c.id === defaultCategoryId)?.name || '発音表記について'}
                    </div>
                    {(membershipType === 'subscription' || membershipType === 'lifetime') ? (
                      <button
                        onClick={() => setShowCategoryPicker(true)}
                        disabled={isSavingDefaultCategory}
                        style={{
                          padding: '6px 12px',
                          backgroundColor: '#3b82f6',
                          color: 'white',
                          border: 'none',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: isSavingDefaultCategory ? 'not-allowed' : 'pointer',
                          opacity: isSavingDefaultCategory ? 0.6 : 1,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {isSavingDefaultCategory ? '保存中...' : '変更'}
                      </button>
                    ) : (
                      <div style={{
                        padding: '6px 12px',
                        backgroundColor: '#f3f4f6',
                        color: '#9ca3af',
                        border: 'none',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 600,
                        whiteSpace: 'nowrap'
                      }}>
                        ブロンズは変更不可
                      </div>
                    )}
                  </div>

                  <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                  <div style={{ fontSize: 12, color: '#6b7280' }}>アカウント情報</div>
                  
                  {/* ユーザーネーム */}
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: '#6b7280', marginBottom: 4 }}>ユーザーネーム</label>
                    {!isEditingUsername ? (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <div style={{
                          flex: 1,
                          padding: '6px 8px',
                          backgroundColor: '#f9fafb',
                          borderRadius: 6,
                          border: '1px solid #e5e7eb',
                          fontSize: 12,
                          color: '#1f2937'
                        }}>
                          {user?.user_metadata?.username || 'ユーザーネーム未設定'}
                        </div>
                        <button
                          onClick={() => {
                            setIsEditingUsername(true);
                            setNewUsername(user?.user_metadata?.username || '');
                            setUsernameError(null);
                          }}
                          style={{
                            padding: '6px 12px',
                            backgroundColor: '#3b82f6',
                            color: 'white',
                            border: 'none',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          変更
                        </button>
                      </div>
                    ) : (
                      <div>
                        {usernameError && (
                          <div style={{
                            padding: '6px 8px',
                            backgroundColor: '#fee2e2',
                            border: '1px solid #fecaca',
                            borderRadius: 6,
                            color: '#dc2626',
                            fontSize: 11,
                            marginBottom: 6
                          }}>
                            {usernameError}
                          </div>
                        )}
                        <input
                          type="text"
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '6px 8px',
                            border: '1px solid #d1d5db',
                            borderRadius: 6,
                            fontSize: 12,
                            marginBottom: 6,
                            boxSizing: 'border-box'
                          }}
                          placeholder="新しいユーザーネーム"
                        />
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            onClick={handleUsernameChange}
                            style={{
                              flex: 1,
                              padding: '6px',
                              backgroundColor: '#10b981',
                              color: 'white',
                              border: 'none',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingUsername(false);
                              setUsernameError(null);
                              setNewUsername('');
                            }}
                            style={{
                              flex: 1,
                              padding: '6px',
                              backgroundColor: '#6b7280',
                              color: 'white',
                              border: 'none',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            キャンセル
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {/* パスワード */}
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: '#6b7280', marginBottom: 4 }}>パスワード</label>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <div style={{
                        flex: 1,
                        padding: '6px 8px',
                        backgroundColor: '#f9fafb',
                        borderRadius: 6,
                        border: '1px solid #e5e7eb',
                        fontSize: 12,
                        color: '#1f2937'
                      }}>
                        ••••••••
                      </div>
                      <button
                        onClick={() => setShowPasswordChange(!showPasswordChange)}
                        style={{
                          padding: '6px 12px',
                          backgroundColor: '#3b82f6',
                          color: 'white',
                          border: 'none',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        変更
                      </button>
                    </div>
                    
                    {/* パスワード変更フォーム */}
                    {showPasswordChange && (
                      <div style={{
                        marginTop: 8,
                        padding: 8,
                        backgroundColor: '#f0f9ff',
                        borderRadius: 6,
                        border: '1px solid #bfdbfe'
                      }}>
                        {passwordError && (
                          <div style={{
                            padding: '6px 8px',
                            backgroundColor: '#fee2e2',
                            border: '1px solid #fecaca',
                            borderRadius: 6,
                            color: '#dc2626',
                            fontSize: 11,
                            marginBottom: 6
                          }}>
                            {passwordError}
                          </div>
                        )}
                        {passwordSuccess && (
                          <div style={{
                            padding: '6px 8px',
                            backgroundColor: '#dcfce7',
                            border: '1px solid #bbf7d0',
                            borderRadius: 6,
                            color: '#16a34a',
                            fontSize: 11,
                            marginBottom: 6
                          }}>
                            パスワードが正常に変更されました
                          </div>
                        )}
                        <div style={{ marginBottom: 6, position: 'relative' }}>
                          <input
                            type={showNewPassword ? 'text' : 'password'}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              paddingRight: '2rem',
                              border: '1px solid #d1d5db',
                              borderRadius: 6,
                              fontSize: 12,
                              boxSizing: 'border-box'
                            }}
                            placeholder="新しいパスワード（6文字以上）"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword(!showNewPassword)}
                            style={{
                              position: 'absolute',
                              right: '6px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: '14px',
                              color: '#6b7280',
                              padding: '2px'
                            }}
                          >
                            {showNewPassword ? '🙈' : '👁️'}
                          </button>
                        </div>
                        <div style={{ marginBottom: 6, position: 'relative' }}>
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              paddingRight: '2rem',
                              border: '1px solid #d1d5db',
                              borderRadius: 6,
                              fontSize: 12,
                              boxSizing: 'border-box'
                            }}
                            placeholder="新しいパスワード（確認）"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            style={{
                              position: 'absolute',
                              right: '6px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: '14px',
                              color: '#6b7280',
                              padding: '2px'
                            }}
                          >
                            {showConfirmPassword ? '🙈' : '👁️'}
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            onClick={handlePasswordChange}
                            style={{
                              flex: 1,
                              padding: '6px',
                              backgroundColor: '#10b981',
                              color: 'white',
                              border: 'none',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowPasswordChange(false);
                              setPasswordError(null);
                              setPasswordSuccess(false);
                              setNewPassword('');
                              setConfirmPassword('');
                              setShowNewPassword(false);
                              setShowConfirmPassword(false);
                            }}
                            style={{
                              flex: 1,
                              padding: '6px',
                              backgroundColor: '#6b7280',
                              color: 'white',
                              border: 'none',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            キャンセル
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                    <button
                    className="acct-logout"
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      console.log('ログアウトボタンクリック');
                      try {
                        setShowAccountMenu(false);
                        const { error } = await supabase.auth.signOut();
                        if (error) {
                          console.error('ログアウトエラー:', error);
                          alert('ログアウトに失敗しました: ' + error.message);
                        } else {
                          console.log('ログアウト成功');
                          router.refresh();
                          router.push('/login');
                        }
                      } catch (err) {
                        console.error('ログアウト例外:', err);
                        alert('ログアウトに失敗しました');
                      }
                    }}
                    onTouchStart={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      console.log('ログアウトボタンタッチ');
                      try {
                        setShowAccountMenu(false);
                        const { error } = await supabase.auth.signOut();
                        if (error) {
                          console.error('ログアウトエラー:', error);
                          alert('ログアウトに失敗しました: ' + error.message);
                        } else {
                          console.log('ログアウト成功');
                          router.refresh();
                          router.push('/login');
                        }
                      } catch (err) {
                        console.error('ログアウト例外:', err);
                        alert('ログアウトに失敗しました');
                      }
                    }}
                    style={{ 
                      height: 36, 
                      borderRadius: 8, 
                      border: '1px solid #e5e7eb', 
                      background: '#fff', 
                      cursor: 'pointer', 
                      fontWeight: 700,
                      touchAction: 'manipulation',
                      WebkitTapHighlightColor: 'transparent',
                      width: '100%',
                      fontSize: '14px'
                    }}
                  >ログアウト</button>
                </div>
              </div>
            )}
          </div>

          {/* 検索エリア */}
          <div className="slot-search" style={{ 
            marginBottom: '1rem',
            padding: isMobile ? '0 1rem' : '0 1.5rem'
          }}>
            {/* 
              ⚠️ IMPORTANT: フォルダアイコンの中央配置設定
              - ラッパdiv / 入力欄 / アイコンラッパの高さは完全に一致させる
              - 入力欄のline-heightも高さと一致させる
              - フォーカス時はboxShadowではなくoutlineを使用する
              - 変更時はdocs/FOLDER_ICON_CENTERING_SOLUTION.mdを参照
            */}
            <div className="search-phrase-wrap" style={{ 
              position: 'relative',
              height: '60px'
            }}>
              <style>{`
                .usage-hints {
                  font-size: inherit;
                }
                .search-phrase-wrap { container-type: inline-size; }
                .search-phrase-input::placeholder {
                  font-size: min(1rem, calc((100cqi - 5rem) / 28));
                }
                .convert-caption-col { container-type: inline-size; }
                .convert-caption {
                  width: 100%;
                  white-space: normal;
                  text-align: center;
                  line-height: 1.35;
                  color: #6b7280;
                  font-size: clamp(0.6rem, calc(100cqi / 14), 0.75rem);
                }
              `}</style>
              <input
              type="text"
                className="search-phrase-input"
                placeholder={convertDir === 'jp' ? '日本語を入力してください' : '広東語を入力してください'}
              value={searchQuery}
                maxLength={getMaxTextLength()}
                onChange={(e) => {
                  const newValue = e.target.value;
                  const maxLength = getMaxTextLength();
                  // 会員別の最大文字数制限
                  if (newValue.length <= maxLength) {
                    setSearchQuery(newValue);
                  } else {
                    // 制限を超えた場合は警告を表示（ただし、コピペなどで一気に入力された場合）
                    const limitText = membershipType === 'free' ? '1,000文字' : '無制限';
                    alert(`入力できる文字数は最大${limitText}です。現在の文字数: ${newValue.length}`);
                    setSearchQuery(newValue.substring(0, maxLength));
                  }
                }}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    if (blueLoading || greenLoading) return;
                    if (convertDir === 'jp') {
                      setGreenLoading(true);
                      try { await handleTranslateAndConvert(searchQuery); } finally { setGreenLoading(false); }
                    } else {
                      setBlueLoading(true);
                      try { await handleSearch(searchQuery, { slangReading: true }); } finally { setBlueLoading(false); }
                    }
                  }
                }}
              style={{
                height: '60px',
                lineHeight: '60px',
                fontSize: '16px',
                width: '100%',
                maxWidth: '100%',
                boxSizing: 'border-box',
                padding: '0 3.5rem 0 1.25rem',
                border: '1px solid rgba(0,0,0,0.1)',
                borderRadius: '12px',
                marginBottom: 0,
                backgroundColor: '#ffffff',
                boxShadow: 'none',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                outline: 'none'
              }}
              onFocus={(e) => {
                e.currentTarget.style.outline = '3px solid #1db99a';
                (e.currentTarget as HTMLInputElement).style.outlineOffset = '2px';
                e.currentTarget.style.borderColor = '#1db99a';
              }}
              onBlur={(e) => {
                e.currentTarget.style.outline = 'none';
                e.currentTarget.style.borderColor = 'rgba(244,239,230,0.13)';
              }}
            />
              {/* 右端フォルダアイコン */}
                <label
                  data-line-guest-allow=""
                  title="写真・PDFを読み取り"
                  aria-label="写真・PDFを読み取り"
                  style={{
                    position: 'absolute',
                    right: isMobile ? '0.5rem' : '0.75rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: isImporting ? 'rgba(229,231,235,0.6)' : 'transparent',
                    border: 'none',
                    cursor: isImporting ? 'not-allowed' : 'pointer',
                    padding: 0,
                    margin: 0,
                    lineHeight: 0,
                    color: '#6b7280',
                    width: isMobile ? 40 : 48,
                    height: isMobile ? 40 : 48,
                    minHeight: 0,
                    borderRadius: 9999,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: 'none',
                    zIndex: 3,
                    opacity: isImporting ? 0.7 : 1,
                  }}
                  onMouseEnter={(e) => {
                    if (isImporting) return;
                    e.currentTarget.style.color = '#111827';
                    e.currentTarget.style.background = '#f3f4f6';
                  }}
                  onMouseLeave={(e) => {
                    if (isImporting) return;
                    e.currentTarget.style.color = '#6b7280';
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <span style={{ pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {isImporting ? (
                    <Spinner
                      size={isMobile ? 22 : 26}
                      borderColor="#2563eb"
                      trackColor="rgba(37,99,235,0.25)"
                    />
                  ) : (
                    <FolderIcon size={isMobile ? 28 : 32} yOffset={0} />
                  )}
                  </span>
            <input
              id="phrase-photo-input"
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.heic,.heif"
              disabled={isImporting}
              data-line-guest-allow=""
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                opacity: 0,
                fontSize: '16px',
                zIndex: 2,
                cursor: 'pointer',
              }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                
                // ブロンズ会員のOCR回数制限チェック
                if (membershipType === 'free') {
                  if (ocrUsageCount >= ocrUsageLimit) {
                    alert(`OCR機能の使用回数が上限（${ocrUsageLimit}回）に達しました。\nシルバーまたはゴールド会員になると無制限でご利用いただけます。`);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                    return;
                  }
                }
                
                try {
                  setIsImporting(true);
                  setImportProgress(null);
                  setImportMessage('読み取り中...');
                  lastImportWasOcrRef.current = true;
                  
                  const fileName = file.name.toLowerCase();
                  const fileType = file.type;
                  const executeTranslation = async (textForTranslation: string) => {
                    try {
                      setIsTranslatingAfterImport(true);
                      setPostImportMessage('翻訳と音声生成変換中（広東語）...');
                      setSearchQuery('');
                      await handleSearch(textForTranslation);
                    } finally {
                      setIsTranslatingAfterImport(false);
                      setPostImportMessage(null);
                    }
                  };
                  
                  const isPdf = fileName.endsWith('.pdf') || fileType === 'application/pdf';
                  // 画像ファイルの場合（自動OCR実行）
                  if (!isPdf) {
                    setImportMessage('OCR実行中（広東語）...');
                    const text = await runOcr(file, (p) => setImportProgress(p));
                    const sanitized = sanitizeImportedText(text);
                    if (!sanitized) {
                      alert('画像からテキストを読み取れませんでした。');
                      lastImportWasOcrRef.current = false;
                    } else {
                      // OCR使用を記録
                      try {
                        await fetch('/api/ocr/track-usage', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            fileType: 'image',
                            characterCount: sanitized.length
                          }),
                        });
                        // 使用回数を更新
                        setOcrUsageCount(prev => prev + 1);
                      } catch (trackErr) {
                        console.error('OCR使用記録エラー:', trackErr);
                      }
                      
                      const maxLength = getMaxTextLength();
                      if (membershipType === 'free' && sanitized.length > maxLength) {
                      const confirmMsg = `OCRで読み取ったテキストが1,000文字を超えています（${sanitized.length}文字）。\n最初の1,000文字のみを翻訳に使用しますか？`;
                      if (confirm(confirmMsg)) {
                          await executeTranslation(sanitized.substring(0, maxLength));
                        return;
                      } else {
                        lastImportWasOcrRef.current = false;
                      }
                    } else {
                      await executeTranslation(sanitized);
                      return;
                      }
                    }
                  }
                  // PDFファイルの場合（自動テキスト抽出→OCR）
                  else if (fileName.endsWith('.pdf')) {
                    setImportMessage('PDFからテキスト抽出中...');
                    let text = await extractTextFromPdf(file, (p) => setImportProgress(p));
                    
                    // テキストが抽出できない場合（スキャンPDF）、OCRを試す
                    if (!text || text.trim().length === 0) {
                      setImportMessage('PDFからテキストを抽出できませんでした。OCRで読み取り中...');
                      // PDFを画像としてOCR処理するため、Canvasに変換
                      try {
                        const pdfjsLib: any = await import('pdfjs-dist');
                        if (pdfjsLib?.GlobalWorkerOptions) {
                          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
                        }
                        const arrayBuffer = await file.arrayBuffer();
                        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
                        const pdf = await loadingTask.promise;
                        const maxPages = Math.min(pdf.numPages, 5); // OCRは最大5ページまで
                        let ocrText = '';
                        
                        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
                          const page = await pdf.getPage(pageNum);
                          // OCR精度向上のため、解像度を上げる（2.0 → 3.0）
                          const viewport = page.getViewport({ scale: 3.0 });
                          const canvas = document.createElement('canvas');
                          const context = canvas.getContext('2d');
                          if (!context) continue;
                          
                          canvas.height = viewport.height;
                          canvas.width = viewport.width;
                          
                          await page.render({ canvasContext: context, viewport }).promise;
                          
                          // CanvasをBlobに変換してOCR実行（Promiseでラップ）
                          const blob = await new Promise<Blob | null>((resolve) => {
                            canvas.toBlob((blob) => resolve(blob), 'image/png');
                          });
                          
                          if (blob) {
                            const imageFile = new File([blob], `page-${pageNum}.png`, { type: 'image/png' });
                            const pageText = await runOcr(imageFile, (p) => {
                              const totalProgress = ((pageNum - 1) / maxPages) * 100 + (p / maxPages);
                              setImportProgress(Math.round(totalProgress));
                            });
                            ocrText += pageText + '\n';
                          }
                        }
                        
                        text = ocrText.trim();
                        const sanitized = sanitizeImportedText(text);
                        if (!sanitized) {
                          alert('PDFからテキストを読み取れませんでした。');
                          lastImportWasOcrRef.current = false;
                        } else {
                          // OCR使用を記録（PDFのOCR処理）
                          try {
                            await fetch('/api/ocr/track-usage', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                fileType: 'pdf',
                                characterCount: sanitized.length
                              }),
                            });
                            // 使用回数を更新
                            setOcrUsageCount(prev => prev + 1);
                          } catch (trackErr) {
                            console.error('OCR使用記録エラー:', trackErr);
                          }
                          
                          const maxLength = getMaxTextLength();
                          if (membershipType === 'free' && sanitized.length > maxLength) {
                          const confirmMsg = `PDFから読み取ったテキストが1,000文字を超えています（${sanitized.length}文字）。\n最初の1,000文字のみを翻訳に使用しますか？`;
                          if (confirm(confirmMsg)) {
                              await executeTranslation(sanitized.substring(0, maxLength));
                            return;
                          } else {
                            lastImportWasOcrRef.current = false;
                          }
                        } else {
                          await executeTranslation(sanitized);
                          return;
                          }
                        }
                      } catch (ocrErr: any) {
                        console.error('PDF OCRエラー:', ocrErr);
                        alert('PDFのOCR処理中にエラーが発生しました: ' + (ocrErr?.message || String(ocrErr)));
                      }
                    } else {
                      const sanitized = sanitizeImportedText(text);
                      if (!sanitized) {
                        alert('PDFからテキストを読み取れませんでした。');
                        lastImportWasOcrRef.current = false;
                      } else {
                        // PDF読み取り使用を記録（テキスト抽出）
                        try {
                          await fetch('/api/ocr/track-usage', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              fileType: 'pdf',
                              characterCount: sanitized.length
                            }),
                          });
                          // 使用回数を更新
                          setOcrUsageCount(prev => prev + 1);
                        } catch (trackErr) {
                          console.error('OCR使用記録エラー:', trackErr);
                        }
                        
                        const maxLength = getMaxTextLength();
                        if (membershipType === 'free' && sanitized.length > maxLength) {
                        const confirmMsg = `PDFから抽出したテキストが1,000文字を超えています（${sanitized.length}文字）。\n最初の1,000文字のみを翻訳に使用しますか？`;
                        if (confirm(confirmMsg)) {
                            await executeTranslation(sanitized.substring(0, maxLength));
                          return;
                        } else {
                          lastImportWasOcrRef.current = false;
                        }
                      } else {
                        await executeTranslation(sanitized);
                        return;
                        }
                      }
                    }
                  } else {
                    alert('PDFまたは画像ファイルを選択してください。');
                    lastImportWasOcrRef.current = false;
                  }
                } catch (err: any) {
                  console.error(err);
                  alert('読み取り中にエラーが発生しました: ' + (err?.message || String(err)));
                  lastImportWasOcrRef.current = false;
                } finally {
                  setIsImporting(false);
                  setImportProgress(null);
                  setImportMessage(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }
              }}
            />
                </label>
            </div>
            <div className="home-count-row">
              <span className={quotaLimited && quotaOcrRatio <= 0.2 ? 'home-meter low' : 'home-meter'}>
                <span className="m-bar"><i style={{ width: quotaLimited ? quotaBar(quotaOcrRatio) : '100%' }} /></span>
                {quotaLimited ? `OCR ${ocrUsageCount} / ${ocrUsageLimit}回` : 'OCR 無制限'}
              </span>
              <span className={membershipType === 'free' && searchQuery.length > 900 ? 'home-count over' : 'home-count'}>
                {membershipType === 'free'
                  ? `入力可能文字数: ${searchQuery.length} / 1,000文字`
                  : '入力可能文字数: （無制限）'}
              </span>
            </div>
              
              {isImporting && (
                <div
                  style={{
                    marginTop: '0.65rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: isMobile ? '0.8rem' : '0.875rem',
                    fontWeight: 600,
                    color: '#2563eb',
                  }}
                >
                  <Spinner
                    size={isMobile ? 18 : 20}
                    borderColor="#2563eb"
                    trackColor="rgba(37,99,235,0.25)"
                  />
                  <span>{importMessage ?? 'ファイルを処理しています...'}</span>
                </div>
              )}
              {isTranslatingAfterImport && (
                <div
                  style={{
                    marginTop: '0.65rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: isMobile ? '0.8rem' : '0.875rem',
                    fontWeight: 600,
                    color: '#2563eb',
                  }}
                >
                  <Spinner
                    size={isMobile ? 18 : 20}
                    borderColor="#2563eb"
                    trackColor="rgba(37,99,235,0.25)"
                  />
                  <span>{postImportMessage ?? '翻訳と音声生成変換中（広東語）...'}</span>
                </div>
              )}

            <div className="home-modes" style={{ display: 'flex', flexWrap: 'nowrap', gap: isMobile ? '0.35rem' : '0.5rem', alignItems: 'flex-start', marginTop: isMobile ? '0.75rem' : '0.85rem' }}>
              <div className="convert-caption-col" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
              <button
                type="button"
                className="home-mode home-mode-jp"
                aria-pressed={convertDir === 'jp'}
                aria-label="日本語入力→広東語発音+翻訳変換"
                onClick={async () => {
                  setConvertDir('jp');
                  if (greenLoading) return;
                  playHapticAndSound();
                  setGreenLoading(true);
                  try { await handleTranslateAndConvert(searchQuery); } finally { setGreenLoading(false); }
                }}
                disabled={greenLoading}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: isMobile ? '0.45rem 0.2rem' : '0.55rem 0.4rem',
                  minHeight: isMobile ? '4.3rem' : '5.1rem',
                  fontSize: isMobile ? '1.05rem' : '1.35rem',
                  borderRadius: '12px',
                  background: greenLoading ? 'linear-gradient(145deg, #d1d5db, #9ca3af)' : 'linear-gradient(145deg, #34C759, #248A3D)',
                  color: 'white',
                  border: 'none',
                  cursor: greenLoading ? 'not-allowed' : 'pointer',
                  fontWeight: '600',
                  boxShadow: greenLoading ? '0 2px 6px rgba(0,0,0,0.1)' : '0 4px 12px rgba(52,199,89,0.3), inset 0 1px 0 rgba(255,255,255,0.2)',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: 'scale(1)'
                }}
                onMouseEnter={(e) => {
                  if (!greenLoading) {
                    e.currentTarget.style.transform = 'scale(1.02) translateY(-1px)';
                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(52,199,89,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'scale(1)';
                  if (!greenLoading) {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(52,199,89,0.3), inset 0 1px 0 rgba(255,255,255,0.2)';
                  }
                }}
                onMouseDown={(e) => {
                  if (!greenLoading) {
                    e.currentTarget.style.transform = 'scale(0.98)';
                  }
                }}
                onMouseUp={(e) => {
                  if (!greenLoading) {
                    e.currentTarget.style.transform = 'scale(1.02) translateY(-1px)';
                  }
                }}
              >
                {greenLoading ? (
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <Spinner
                      size={isMobile ? 18 : 20}
                      borderColor="#ffffff"
                      trackColor="rgba(255,255,255,0.35)"
                      borderWidth={2}
                    />
                    <span style={{ fontSize: isMobile ? '0.8rem' : '0.9rem' }}>音声生成変換中</span>
                  </span>
                ) : (
                  <>
                    <span className="home-mode-flags" aria-hidden="true"><span>🇯🇵</span><span className="arrow">→</span><span>🇭🇰</span></span>
                    <span className="home-mode-label">日本語入力→広東語発音+翻訳変換</span>
                    <span className="home-mode-meta"><span className="home-mode-state">{convertDir === 'jp' ? '選択中' : '選ぶ'}</span></span>
                  </>
                )}
              </button>
              <div className="convert-caption">
                {isMobile ? (
                  <>
                    日本語入力→広東語
                    <br />
                    発音+翻訳変換
                  </>
                ) : (
                  '日本語入力→広東語発音+翻訳変換'
                )}
              </div>
              </div>
              <div className="convert-caption-col" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
              <button
                type="button"
                className="home-mode home-mode-hk"
                aria-pressed={convertDir === 'hk'}
                aria-label="広東語入力→日本語発音+翻訳変換"
                onClick={async () => {
                  setConvertDir('hk');
                  if (blueLoading) return;
                  playHapticAndSound();
                  setBlueLoading(true);
                  try { await handleSearch(searchQuery, { slangReading: true }); } finally { setBlueLoading(false); }
                }}
                disabled={blueLoading}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: isMobile ? '0.45rem 0.2rem' : '0.55rem 0.4rem',
                  minHeight: isMobile ? '4.3rem' : '5.1rem',
                  fontSize: isMobile ? '1.05rem' : '1.35rem',
                  borderRadius: '12px',
                  background: blueLoading ? 'linear-gradient(145deg, #d1d5db, #9ca3af)' : 'linear-gradient(145deg, #007AFF, #0051D5)',
                  color: 'white',
                  border: 'none',
                  cursor: blueLoading ? 'not-allowed' : 'pointer',
                  fontWeight: '600',
                  boxShadow: blueLoading ? '0 2px 6px rgba(0,0,0,0.1)' : '0 4px 12px rgba(0,122,255,0.3), inset 0 1px 0 rgba(255,255,255,0.2)',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: 'scale(1)'
                }}
                onMouseEnter={(e) => {
                  if (!blueLoading) {
                    e.currentTarget.style.transform = 'scale(1.02) translateY(-1px)';
                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,122,255,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'scale(1)';
                  if (!blueLoading) {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,122,255,0.3), inset 0 1px 0 rgba(255,255,255,0.2)';
                  }
                }}
                onMouseDown={(e) => {
                  if (!blueLoading) {
                    e.currentTarget.style.transform = 'scale(0.98)';
                  }
                }}
                onMouseUp={(e) => {
                  if (!blueLoading) {
                    e.currentTarget.style.transform = 'scale(1.02) translateY(-1px)';
                  }
                }}
              >
                {blueLoading ? (
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <Spinner
                      size={isMobile ? 18 : 20}
                      borderColor="#ffffff"
                      trackColor="rgba(255,255,255,0.35)"
                      borderWidth={2}
                    />
                    <span style={{ fontSize: isMobile ? '0.8rem' : '0.9rem' }}>音声生成変換中</span>
                  </span>
                ) : (
                  <>
                    <span className="home-mode-flags" aria-hidden="true"><span>🇭🇰</span><span className="arrow">→</span><span>🇯🇵</span></span>
                    <span className="home-mode-label">広東語入力→日本語発音+翻訳変換</span>
                    <span className="home-mode-meta"><span className="home-mode-state">{convertDir === 'hk' ? '選択中' : '選ぶ'}</span></span>
                  </>
                )}
              </button>
              <div className="convert-caption">
                {isMobile ? (
                  <>
                    広東語入力→日本語
                    <br />
                    発音+翻訳変換
                  </>
                ) : (
                  '広東語入力→日本語発音+翻訳変換'
                )}
              </div>
              </div>
              <div className="convert-caption-col" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
              <button
                type="button"
                className="home-mode home-mode-live"
                aria-label="同時通訳"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  playHapticAndSound();
                  enterHiddenMode();
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: isMobile ? '0.45rem 0.2rem' : '0.55rem 0.4rem',
                  fontSize: isMobile ? '0.95rem' : '1.15rem',
                  minHeight: isMobile ? '4.3rem' : '5.1rem',
                  lineHeight: 1,
                  borderRadius: '12px',
                  background: 'linear-gradient(145deg, #FF9F0A, #C77700)',
                  color: 'white',
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: '600',
                  boxShadow: '0 4px 12px rgba(255,159,10,0.3), inset 0 1px 0 rgba(255,255,255,0.2)',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: 'scale(1)',
                  touchAction: 'manipulation',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'scale(1.02) translateY(-1px)';
                  e.currentTarget.style.boxShadow = '0 6px 16px rgba(255,159,10,0.4), inset 0 1px 0 rgba(255,255,255,0.2)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'scale(1)';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(255,159,10,0.3), inset 0 1px 0 rgba(255,255,255,0.2)';
                }}
                onMouseDown={(e) => {
                  e.currentTarget.style.transform = 'scale(0.98)';
                }}
                onMouseUp={(e) => {
                  e.currentTarget.style.transform = 'scale(1.02) translateY(-1px)';
                }}
              >
                <>
                  <span className="home-mode-flags" aria-hidden="true"><span className="home-mic" aria-hidden="true">🎤</span><span>🇯🇵</span><span className="arrow">→</span><span>🇭🇰</span></span>
                  <span className="home-mode-label">同時通訳</span>
                  <span className="home-mode-meta">
                    <span className="home-mode-state">同時通訳</span>
                    <span>{quotaLimited ? `${interpreterUsageCount} / ${interpreterUsageLimit}回` : '無制限'}</span>
                  </span>
                </>
              </button>
              <div className="convert-caption">
                同時通訳
              </div>
              </div>
            </div>
            <div className="home-count-row">
              <span className={quotaLimited && quotaConvRatio <= 0.2 ? 'home-meter low' : 'home-meter'}>
                <span className="m-bar"><i style={{ width: quotaLimited ? quotaBar(quotaConvRatio) : '100%' }} /></span>
                {quotaLimited ? `変換 ${conversionUsage.daily} / ${CONVERSION_DAILY_LIMIT}回` : '変換 無制限'}
              </span>
              <span className={quotaLimited && quotaTransRatio <= 0.2 ? 'home-meter low' : 'home-meter'}>
                <span className="m-bar"><i style={{ width: quotaLimited ? quotaBar(quotaTransRatio) : '100%' }} /></span>
                {quotaLimited ? `翻訳 ${conversionUsage.chars.toLocaleString()} / ${CONVERSION_CHAR_LIMIT.toLocaleString()}文字` : '翻訳 無制限'}
              </span>
            </div>
          </div>

          <div className="slot-chips">
            <div className="home-chips" aria-label="検索の例">
              <span>たとえば</span>
              {['唔該', '加油', '好正', 'お会計', 'レモンティー'].map((example) => (
                <button
                  key={example}
                  type="button"
                  className="home-chip"
                  lang={/[\u3040-\u30ff]/.test(example) ? 'ja' : 'zh-Hant'}
                  onClick={() => setSearchQuery(example)}
                >
                  {example}
                </button>
              ))}
            </div>
            <div className="home-steps" aria-label="使い方は3ステップだけ">
              <div className="home-step"><span className="n">1</span><div><b>言葉を選ぶ</b><p>検索するか、カードをタップ。それだけ。</p></div></div>
              <div className="home-step is-main"><span className="n">2</span><div><b>ボタンを押す</b><p>赤い「聞く」を押せば、発音がすぐ流れる。</p></div></div>
              <div className="home-step"><span className="n">3</span><div><b>真似して言う</b><p>カタカナを見ながら口に出すだけ。完了。</p></div></div>
            </div>
          </div>

          <div className="slot-night">
            <div className="home-night-frame" aria-hidden="false">
              <span className="home-try">まずは押してみて</span>
              <div className="home-float mini">
                <div className="home-float-hanzi" lang="zh-Hant">唔該</div>
                <div className="home-float-mid">
                  <b>ありがとう／すみません</b>
                  <span>m4 goi1</span>
                </div>
                <button
                  type="button"
                  className="home-play sm"
                  aria-label="唔該 の発音を聞く"
                  onClick={() => { void handleSearch('唔該', { slangReading: true }); }}
                >
                  聞く
                </button>
              </div>
              <div className="home-float">
                <div className="home-float-hanzi" lang="zh-Hant">好正</div>
                <div className="home-float-mid">
                  <b>めっちゃいい！最高！</b>
                  <span>hou2 zeng3</span>
                </div>
                <div className="home-float-kata">ホウジェン</div>
                <button
                  type="button"
                  className="home-play"
                  aria-label="好正 の発音を聞く"
                  onClick={() => { void handleSearch('好正', { slangReading: true }); }}
                >
                  押して聞く
                </button>
              </div>
            </div>
            <p className="home-photo-cap">赤いボタンを押すだけで、発音が聞けます。</p>
          </div>

          {/* エラー表示 */}
          {error && (
            <div className="slot-dict" style={{ 
              marginBottom: '1rem', 
              padding: '1rem', 
              border: '1px solid #ef4444', 
              borderRadius: '4px', 
              background: '#fee2e2', 
              color: '#991b1b',
              fontSize: isMobile ? '0.875rem' : '1rem'
            }}>
              {error}
            </div>
          )}
          {/* 数字カテゴリー専用ツール */}
          {isNumbersCategory && (
            <div
              className="slot-dict"
              style={{
                marginBottom: '1.5rem',
                background: '#0b1120',
                borderRadius: '20px',
                padding: isMobile ? '1rem' : '1.5rem',
                boxShadow: '0 18px 36px rgba(8,15,30,0.35)',
                border: '1px solid rgba(148,163,184,0.15)',
                color: '#e2e8f0',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: isMobile ? '0.9rem' : '1.1rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                    background: '#111c2f',
                    borderRadius: '16px',
                    padding: isMobile ? '0.95rem' : '1.15rem',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
                    border: '1px solid rgba(30,41,59,0.6)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.75rem',
                      opacity: 0.7,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>{calculatorHistory}</span>
                    {calculatorError && <span style={{ color: '#fbbf24' }}>{calculatorError}</span>}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: '0.35rem',
                    }}
                    >
                      <div
                        style={{
                          fontSize: isMobile ? '2rem' : '2.4rem',
                          fontWeight: 700,
                          lineHeight: 1.1,
                          letterSpacing: '0.03em',
                          wordBreak: 'break-word',
                          display: 'flex',
                          alignItems: 'baseline',
                          gap: '0.4rem',
                        }}
                      >
                        <span>{displayInfo.primaryValue}</span>
                        {(displayInfo.primaryLabel || displayInfo.primarySubLabel) && (
                          <span
                            style={{
                              fontSize: '0.7em',
                              display: 'flex',
                              gap: '0.35rem',
                              opacity: 0.8,
                              alignItems: 'baseline',
                            }}
                          >
                            {displayInfo.primaryLabel}
                            {displayInfo.primarySubLabel && (
                              <span style={{ fontSize: '0.8em', opacity: 0.7 }}>{displayInfo.primarySubLabel}</span>
                            )}
                          </span>
                        )}
                      </div>
                      {activeConversionPanel && displayInfo.outputs.length > 0 && (
                        <div
                          style={{
                            width: '100%',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            alignItems: 'flex-start',
                            gap: '0.55rem',
                          }}
                        >
                          {displayInfo.swapMode && (
                            <button
                              type="button"
                              onClick={
                                displayInfo.swapMode === 'currency'
                                  ? handleSwapCurrencyBase
                                  : handleCycleConversionBase
                              }
                              disabled={displayInfo.swapMode === 'currency' && isFetchingRate}
                              aria-label="単位の入れ替え"
                              style={{
                                padding: isMobile ? '0.45rem' : '0.6rem',
                                borderRadius: '999px',
                                border:
                                  displayInfo.swapMode === 'currency'
                                    ? '1px solid rgba(96,165,250,0.35)'
                                    : '1px solid rgba(249,115,22,0.35)',
                                background:
                                  displayInfo.swapMode === 'currency'
                                    ? (isFetchingRate
                                        ? 'rgba(30,41,59,0.85)'
                                        : 'linear-gradient(145deg, #2563eb, #1d4ed8)')
                                    : 'linear-gradient(145deg, #f97316, #ea580c)',
                                color: '#e0f2fe',
                                fontWeight: 700,
                                fontSize: isMobile ? '1rem' : '1.15rem',
                                minWidth: isMobile ? 44 : 50,
                                height: isMobile ? 44 : 50,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow:
                                  displayInfo.swapMode === 'currency'
                                    ? isFetchingRate
                                      ? 'none'
                                      : '0 6px 18px rgba(29,78,216,0.35)'
                                    : '0 6px 18px rgba(234,88,12,0.35)',
                                cursor:
                                  displayInfo.swapMode === 'currency' && isFetchingRate ? 'not-allowed' : 'pointer',
                                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                                opacity: displayInfo.swapMode === 'currency' && isFetchingRate ? 0.6 : 1,
                              }}
                              onMouseEnter={(e) => {
                                const isDisabled = displayInfo.swapMode === 'currency' && isFetchingRate;
                                if (isDisabled) return;
                                e.currentTarget.style.boxShadow =
                                  displayInfo.swapMode === 'currency'
                                    ? '0 8px 20px rgba(29,78,216,0.45)'
                                    : '0 8px 20px rgba(234,88,12,0.45)';
                                e.currentTarget.style.transform = 'translateY(-2px)';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.boxShadow =
                                  displayInfo.swapMode === 'currency'
                                    ? isFetchingRate
                                      ? 'none'
                                      : '0 6px 18px rgba(29,78,216,0.35)'
                                    : '0 6px 18px rgba(234,88,12,0.35)';
                                e.currentTarget.style.transform = 'translateY(0)';
                              }}
                            >
                              ⇄
                            </button>
                          )}
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.35rem',
                              alignItems: 'flex-end',
                              width: '100%',
                            }}
                          >
                            {displayInfo.outputs.map((output) => (
                              <div
                                key={`${output.label}-${output.subLabel ?? ''}`}
                                style={{
                                  fontSize: isMobile ? '1.35rem' : '1.6rem',
                                  fontWeight: 600,
                                  color: '#cbd5f5',
                                  lineHeight: 1.2,
                                  display: 'flex',
                                  alignItems: 'baseline',
                                  gap: '0.45rem',
                                }}
                              >
                                <span>{output.value}</span>
                                <span
                                  style={{
                                    fontSize: '0.75em',
                                    opacity: 0.85,
                                    display: 'flex',
                                    gap: '0.4rem',
                                    alignItems: 'baseline',
                                  }}
                                >
                                  {output.label}
                                  {output.subLabel && (
                                    <span style={{ fontSize: '0.8em', opacity: 0.65 }}>{output.subLabel}</span>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {displayInfo.detail && (
                        <div
                          style={{
                            fontSize: '0.8rem',
                            opacity: 0.65,
                            textAlign: 'right',
                          }}
                        >
                          {displayInfo.detail}
                        </div>
                      )}
                    </div>
                </div>

                <div
                  style={{
                    marginTop: '0.75rem',
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(5, minmax(0, 1fr))' : 'repeat(5, minmax(0, 11rem))',
                    gap: isMobile ? '0.55rem' : '0.65rem',
                    alignItems: 'stretch',
                  }}
                >
                  {calculatorGridLayout.flatMap((row, rowIndex) =>
                    row.map((item, columnIndex) => {
                      const key = `${item.key}-${rowIndex}-${columnIndex}`;
                      switch (item.type) {
                          case 'conversion': {
                            const shortcut = conversionShortcutMap[item.shortcutKey];
                            const isActive =
                              activeConversionPanel === shortcut.panel &&
                              ((shortcut.panel === 'weight' && weightBase === shortcut.unit) ||
                                (shortcut.panel === 'lengthImperial' && lengthBase === shortcut.unit) ||
                                (shortcut.panel === 'area' && areaBase === shortcut.unit) ||
                                (shortcut.panel === 'distance' && distanceBase === shortcut.unit));

                          return renderCalculatorButton(
                            shortcut.label,
                            () => handleQuickConversionClick(shortcut),
                            {
                              variant: isActive ? 'conversionActive' : 'conversion',
                              keyOverride: key,
                            }
                          );
                        }
                        case 'panel': {
                          const isActive = activeConversionPanel === item.panel;
                          return renderCalculatorButton(
                            item.label,
                            () => openConversionPanel(item.panel),
                            {
                              variant: isActive ? 'conversionActive' : 'panel',
                              keyOverride: key,
                            }
                          );
                        }
                        case 'cycle':
                          return renderCalculatorButton(item.label, cycleConversionPanel, {
                            variant: 'cycle',
                            keyOverride: key,
                          });
                        case 'function': {
                            const actionHandlers: Record<CalculatorFunctionAction, () => void> = {
                              clear: handleCalculatorClear,
                              delete: handleCalculatorDelete,
                              percent: handleCalculatorPercent,
                              returnToCalculator: handleReturnToCalculator,
                            };
                            const disabled = false;
                          return renderCalculatorButton(item.label, actionHandlers[item.action], {
                            variant: 'function',
                            keyOverride: key,
                            disabled,
                            isDeleteButton: item.isDeleteButton,
                          });
                        }
                        case 'digit':
                          return renderCalculatorButton(item.digit, () => handleCalculatorDigit(item.digit), {
                            keyOverride: key,
                          });
                        case 'operator':
                          return renderCalculatorButton(item.label, () => handleCalculatorOperator(item.operator), {
                            variant: 'operator',
                            keyOverride: key,
                          });
                        case 'decimal':
                          return renderCalculatorButton(item.label, handleCalculatorDecimal, {
                            keyOverride: key,
                          });
                        case 'equal':
                          return renderCalculatorButton(item.label, handleCalculatorEquals, {
                            variant: 'equal',
                            keyOverride: key,
                          });
                        case 'speak':
                          return renderCalculatorButton(item.label, handleSpeakCalculatorResult, {
                            variant: 'speak',
                            keyOverride: key,
                          });
                        default:
                          return null;
                      }
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ノーマルモード用の非表示audio要素（常にDOMに存在） */}
          <audio 
            ref={normalModeAudioRef}
            style={{ display: 'none' }}
          />
          {/* 結果エリア（学習モード または 入力欄からの検索時に表示） */}
          {((result && (isLearningMode || forceShowResult)) || slangReadingText) && (
            <div ref={searchResultRef} className="home-detail slot-dict" style={{ 
              marginBottom: '1rem', 
              padding: isMobile ? '1rem' : '1.5rem', 
              border: '1px solid #d1d5db', 
              borderRadius: '8px', 
              background: 'white'
            }}>
              {/* 長文の場合の表示/非表示ボタン */}
              {(((result?.readingText || result?.translatedText || searchQuery).length > 50)) && (
                <div style={{ marginBottom: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setShowPronunciationDetails(!showPronunciationDetails)}
                    style={{
                      padding: isMobile ? '6px 12px' : '8px 16px',
                      fontSize: isMobile ? '0.75rem' : '0.875rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(0,0,0,0.1)',
                      background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.04)',
                      cursor: 'pointer',
                      color: '#111827',
                      fontWeight: '600',
                      transition: 'all 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.08)';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.04)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    {showPronunciationDetails ? '発音を非表示' : '発音を表示'}
                  </button>
                </div>
              )}
              
              {/* 粵拼とスラング式カタカナ（長文の場合は表示/非表示切り替え可能） */}
              {showPronunciationDetails && (
                slangReadingText ? (
                  <SlangAlignedReading
                    text={slangReadingText}
                    meaningHint={result?.japaneseTranslation || result?.originalText || ''}
                    bookmarked={phraseBookmarks.some((item) => item.phrase === slangReadingText.trim())}
                    onToggleBookmark={togglePhraseBookmark}
                  />
                ) : (
                  result && !suppressLegacyReading && (
                    <>
                      <p className="home-jyut" style={{ fontSize: isMobile ? '0.875rem' : '1rem' }}>
                        <strong style={{ textDecoration: 'underline' }}>粵拼： {result.jyutping}</strong>
                      </p>
                      <p className="home-kata" style={{ fontSize: isMobile ? '0.875rem' : '1rem' }}>
                        <strong style={{ textDecoration: 'underline' }}>スラング式カタカナ： {result.katakana}</strong>
                      </p>
                    </>
                  )
                )
              )}
              
              {translationLine && (
                <div style={{ fontSize: isMobile ? '0.875rem' : '1rem', marginTop: '0.75rem' }}>
                  <strong style={{ display: 'block', marginBottom: '0.25rem' }}>翻訳：</strong>
                  <div style={{ lineHeight: 1.6 }}>{translationLine}</div>
                </div>
              )}
              
              {/* 単語音声プレーヤー */}
              {result?.audioBase64 && (
                <div style={{ marginTop: '0.5rem' }}>
                  <p style={{ fontSize: isMobile ? '0.875rem' : '1rem', fontWeight: 'bold', marginBottom: '0.25rem' }}>
                    単語音声:
                  </p>
                  <p style={{ fontSize: isMobile ? '0.875rem' : '1rem', marginBottom: '0.5rem' }}>
                    {result.readingText || result.translatedText || searchQuery}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'nowrap', width: '100%' }}>
                    <PhraseAudioButton
                      audioRef={audioRef}
                      src={`data:audio/mp3;base64,${result.audioBase64}`}
                      playbackRate={parseFloat(playbackSpeed)}
                      isMobile={isMobile}
                    />
                    {/* 再生速度（シルバー・ゴールド会員のみ） */}
                    {membershipType !== 'free' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      <label style={{ fontSize: isMobile ? '0.875rem' : '1rem' }}>再生速度:</label>
                      <select 
                        value={playbackSpeed}
                        onChange={(e) => setPlaybackSpeed(e.target.value)}
                        style={{ 
                          boxSizing: 'border-box',
                          minHeight: isMobile ? '56px' : '48px',
                          height: isMobile ? '56px' : '48px',
                          padding: isMobile ? '0 12px' : '0 16px', 
                          fontSize: isMobile ? '1rem' : '1.05rem',
                          fontWeight: 700, 
                          borderRadius: '16px', 
                          border: '1px solid rgba(0,0,0,0.1)', 
                          background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)',
                          width: 'auto',
                          cursor: 'pointer',
                          outline: 'none',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                        onFocus={(e) => {
                          e.currentTarget.style.borderColor = '#007AFF';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,122,255,0.15), inset 0 1px 0 rgba(255,255,255,0.9)';
                        }}
                        onBlur={(e) => {
                          e.currentTarget.style.borderColor = 'rgba(0,0,0,0.1)';
                          e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)';
                        }}
                      >
                        <option value="0.5">0.5x</option>
                        <option value="0.75">0.75x</option>
                        <option value="1">1x</option>
                        <option value="1.25">1.25x</option>
                        <option value="1.5">1.5x</option>
                        <option value="2">2x</option>
                      </select>
                    </div>
                    )}
                    <button
                      onClick={async () => {
                        const textToCopy = result.readingText || result.translatedText || searchQuery;
                        try {
                          await navigator.clipboard.writeText(textToCopy);
                          setCopySuccess('単語');
                          setTimeout(() => setCopySuccess(null), 2000);
                        } catch (err) {
                          alert('コピーに失敗しました');
                        }
                      }}
                      title="テキストをコピー"
                      style={{
                        boxSizing: 'border-box',
                        minHeight: isMobile ? '56px' : '48px',
                        height: isMobile ? '56px' : '48px',
                        padding: isMobile ? '0 12px' : '0 16px',
                        fontSize: isMobile ? '0.875rem' : '1rem',
                        borderRadius: '16px',
                        border: '1px solid rgba(0,0,0,0.1)',
                        background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)',
                        cursor: 'pointer',
                        color: '#111827',
                        fontWeight: '600',
                        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)';
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      📋 {copySuccess === '単語' ? 'コピーしました' : 'コピー'}
                    </button>
                  </div>
                </div>
              )}

              {cleanedExampleText &&
                cleanedExampleText.length <= 100 &&
                !cleanedExampleText.includes('例文生成エラー') && (
                <div style={{ marginTop: '0.5rem' }}>
                  <div style={{ fontSize: isMobile ? '0.875rem' : '1rem', fontWeight: 'bold', marginBottom: '0.25rem' }}>例文：</div>
                  <div style={{ fontSize: isMobile ? '0.875rem' : '1rem', marginBottom: '0.25rem', lineHeight: 1.6 }}>
                    {cleanedExampleText}
                  </div>
                  {exampleJapaneseText && (
                    <div style={{ fontSize: isMobile ? '0.8rem' : '0.95rem', marginBottom: '0.5rem', color: '#4b5563' }}>
                      <strong style={{ display: 'block', marginBottom: '0.25rem' }}>日本語訳：</strong>
                      <div style={{ lineHeight: 1.6 }}>{exampleJapaneseText}</div>
                    </div>
                  )}
                  {result?.exampleAudioBase64 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'nowrap', width: '100%' }}>
                    <PhraseAudioButton
                      audioRef={exampleAudioRef}
                      src={`data:audio/mp3;base64,${result.exampleAudioBase64}`}
                      playbackRate={parseFloat(examplePlaybackSpeed)}
                      isMobile={isMobile}
                    />
                    {/* 再生速度（シルバー・ゴールド会員のみ） */}
                    {membershipType !== 'free' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      <label style={{ fontSize: isMobile ? '0.875rem' : '1rem' }}>再生速度:</label>
                      <select 
                        value={examplePlaybackSpeed}
                        onChange={(e) => setExamplePlaybackSpeed(e.target.value)}
                        style={{ 
                          boxSizing: 'border-box',
                          minHeight: isMobile ? '56px' : '48px',
                          height: isMobile ? '56px' : '48px',
                          padding: isMobile ? '0 12px' : '0 16px', 
                          fontSize: isMobile ? '1rem' : '1.05rem',
                          fontWeight: 700, 
                          borderRadius: '16px', 
                          border: '1px solid rgba(0,0,0,0.1)', 
                          background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)',
                          width: 'auto',
                          cursor: 'pointer',
                          outline: 'none',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                        onFocus={(e) => {
                          e.currentTarget.style.borderColor = '#007AFF';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,122,255,0.15), inset 0 1px 0 rgba(255,255,255,0.9)';
                        }}
                        onBlur={(e) => {
                          e.currentTarget.style.borderColor = 'rgba(0,0,0,0.1)';
                          e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)';
                        }}
                      >
                        <option value="0.5">0.5x</option>
                        <option value="0.75">0.75x</option>
                        <option value="1">1x</option>
                        <option value="1.25">1.25x</option>
                        <option value="1.5">1.5x</option>
                        <option value="2">2x</option>
                      </select>
                    </div>
                    )}
                    <button
                      onClick={async () => {
                        try {
                          if (cleanedExampleText) {
                            await navigator.clipboard.writeText(cleanedExampleText);
                            setCopySuccess('例文');
                            setTimeout(() => setCopySuccess(null), 2000);
                          }
                        } catch (err) {
                          alert('コピーに失敗しました');
                        }
                      }}
                      title="例文をコピー"
                      style={{
                        boxSizing: 'border-box',
                        minHeight: isMobile ? '56px' : '48px',
                        height: isMobile ? '56px' : '48px',
                        padding: isMobile ? '0 12px' : '0 16px',
                        fontSize: isMobile ? '0.875rem' : '1rem',
                        borderRadius: '16px',
                        border: '1px solid rgba(0,0,0,0.1)',
                        background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)',
                        cursor: 'pointer',
                        color: '#111827',
                        fontWeight: '600',
                        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)';
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      📋 {copySuccess === '例文' ? 'コピーしました' : 'コピー'}
                    </button>
                  </div>
                  )}
                </div>
              )}
            </div>
          )}
          {selectedCategory === 'phrase-bookmarks' && (
            <div style={{
              background: 'white',
              padding: isMobile ? '1rem' : '1.5rem',
              borderRadius: '8px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
              marginBottom: '1.5rem'
            }}>
              <div style={{ fontWeight: 700, marginBottom: '0.75rem' }}>ブックマーク</div>
              {phraseBookmarks.length === 0 ? (
                <div style={{ color: '#6b7280' }}>保存した発音はまだありません</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {phraseBookmarks.map((item) => (
                    <button
                      key={item.phrase}
                      type="button"
                      onClick={() => { void replayPhraseBookmark(item); }}
                      style={{
                        containerType: 'inline-size',
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        background: 'white',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        padding: '0.7rem 0.85rem',
                        cursor: 'pointer',
                        touchAction: 'manipulation',
                      }}
                    >
                      <SlangBookmarkRow phrase={item.phrase} translation={item.translation} source={item.source} query={item.query} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* practiceGroups表示（pronunciation用） */}
          {currentCategory && currentCategory.introContent && currentCategory.practiceGroups && (
            <div id="tones" className="slot-dict home-pronounce-wrap" style={{ 
              background: '#f4efe6', 
              padding: isMobile ? '0 0 1rem' : '0 0 1.5rem', 
              borderRadius: 0, 
              boxShadow: 'none',
              marginBottom: 0
            }}>
              <div 
                dangerouslySetInnerHTML={{ __html: currentCategory.introContent }} 
                className="home-pronounce"
                ref={(el) => {
                  // 隠しモード中は処理をスキップ（パフォーマンスとログの重複を防ぐ）
                  if (isHiddenMode) {
                    return;
                  }
                  
                  if (el && currentCategory.id === 'pronunciation') {
                    // 音声ボタンのイベントリスナーを設定
                    const toneButtons = el.querySelectorAll('.tone-audio-btn');
                    const sequenceButton = el.querySelector('.tone-sequence-btn');
                    
                    // 個別音声ボタン
                    toneButtons.forEach((btn) => {
                      const buttonEl = btn as HTMLElement;
                      if (!buttonEl.dataset.toneKey) {
                        buttonEl.dataset.toneKey = `tone-${toneButtonKeyCounterRef.current++}`;
                      }
                      if (buttonEl.dataset.toneBound === '1') {
                        return;
                      }
                      const handler = (ev: Event) => {
                        ev.stopPropagation();
                        handleToneAudioClick(ev);
                      };
                      buttonEl.addEventListener('click', handler);
                      buttonEl.dataset.toneBound = '1';
                    });
                    
                    // 連続発音ボタン（複数ある可能性があるためquerySelectorAllを使用）
                    const sequenceButtons = el.querySelectorAll('.tone-sequence-btn');
                    if (sequenceButtons.length > 0) {
                      // デバッグログを削除（パフォーマンス改善とログの重複防止）
                      sequenceButtons.forEach((btn, index) => {
                        const sequence = btn.getAttribute('data-sequence');
                        
                        // 既存のイベントリスナーをすべて削除（異なる関数参照を防ぐため）
                        const newBtn = btn.cloneNode(true) as HTMLElement;
                        btn.parentNode?.replaceChild(newBtn, btn);
                        
                        // クリックイベント
                        const clickHandler = (e: Event) => {
                          e.stopPropagation();
                          handleToneSequenceClick(e);
                        };
                        newBtn.addEventListener('click', clickHandler);
                        
                        // タッチアクションとスタイルを設定
                        (newBtn as HTMLElement).style.touchAction = 'manipulation';
                        (newBtn as HTMLElement).style.setProperty('-webkit-tap-highlight-color', 'transparent');
                      });
                    }
                  }
                }}
              />
              {currentCategory.practiceGroups.map((group, gIdx) => {
                // 練習⑦（おまけ）と発音以外（美容院など）は見出しなしで全単語を出す
                const isOmake = group.name === '練習⑦';
                const showUngroupedWords = isOmake || currentCategory.id !== 'pronunciation';
                
                return (
                <div key={gIdx}>
                  <h3 style={{ 
                    fontSize: isMobile ? '1rem' : '1.25rem', 
                    fontWeight: 'bold', 
                    marginTop: '1rem', 
                    marginBottom: '0.5rem' 
                  }}>
                    {group.name === '練習⑦' ? 'おまけ' : group.name}
                  </h3>
                  
                  {/* おまけ・美容院など：見出しなしで全単語 */}
                  {showUngroupedWords ? (
                    <>
                      <div className="home-word-grid" style={{ 
                        display: 'grid', 
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', 
                        gap: '0.5rem',
                        marginBottom: '0.5rem'
                      }}>
                        {group.words.map((word, wIdx) => {
                          const isActive = !isLearningMode && activeWordId === word.chinese;
                          // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                          const categoryId = selectedNoteCategory || currentCategory?.id || '';
                          const favoriteKey = `${categoryId}:${word.chinese}`;
                          const isFavorite = favorites.has(favoriteKey);
                          return (
                            <button
                              key={wIdx}
                              data-active={isActive ? 'true' : 'false'}
                              onClick={(e) => {
                                // 長押しが完了していた場合は通常クリックを防ぐ
                                if (longPressCompletedRef.current) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  return;
                                }
                                // 通常クリックの場合は音声を再生
                                e.preventDefault();
                                e.stopPropagation();
                                handleWordClick(word);
                              }}
                              onTouchStart={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onTouchEnd={handleLongPressEnd}
                              onTouchCancel={handleLongPressEnd}
                              onMouseDown={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onMouseUp={handleLongPressEnd}
                              onMouseLeave={handleLongPressEnd}
                              style={{
                                background: isActive 
                                  ? 'linear-gradient(145deg, #10b981, #059669)' 
                                  : 'white',
                                padding: '0.5rem',
                                borderRadius: '4px',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                border: 'none',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                                touchAction: 'manipulation',
                                position: 'relative',
                                zIndex: 2
                              }}
                            >
                              {/* 星マーク（右上） */}
                              {user && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '0.125rem',
                                    right: '0.125rem',
                                    fontSize: isMobile ? '0.75rem' : '0.875rem',
                                    zIndex: 10,
                                    userSelect: 'none',
                                    pointerEvents: 'none',
                                    color: isFavorite ? '#fbbf24' : '#9ca3af',
                                    textShadow: isFavorite ? '0 0 2px rgba(251, 191, 36, 0.5)' : 'none',
                                    filter: isFavorite ? 'drop-shadow(0 0 1px rgba(251, 191, 36, 0.8))' : 'none'
                                  }}
                                >
                                  {isFavorite ? '★' : '☆'}
                                </div>
                              )}
                              <SlangAlignedReading
                                text={word.chinese}
                                meaningHint={word.japanese}
                                showVariesNote={false}
                                className="home-card-reading"
                              />
                              <span className="home-card-ja">{word.japanese}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    /* 通常の練習（①-⑥） */
                    <>
                      <div className="home-word-grid" style={{ 
                        display: 'grid', 
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', 
                        gap: '0.5rem',
                        marginBottom: '0.5rem'
                      }}>
                        {group.words.slice(0, 6).map((word, wIdx) => {
                          const isActive = !isLearningMode && activeWordId === word.chinese;
                          // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                          const categoryId = selectedNoteCategory || currentCategory?.id || '';
                          const favoriteKey = `${categoryId}:${word.chinese}`;
                          const isFavorite = favorites.has(favoriteKey);
                          return (
                            <button
                              key={wIdx}
                              data-active={isActive ? 'true' : 'false'}
                              onClick={(e) => {
                                // 長押しが完了していた場合は通常クリックを防ぐ
                                if (longPressCompletedRef.current) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  return;
                                }
                                // 通常クリックの場合は音声を再生
                                e.preventDefault();
                                e.stopPropagation();
                                handleWordClick(word);
                              }}
                              onTouchStart={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onTouchEnd={handleLongPressEnd}
                              onTouchCancel={handleLongPressEnd}
                              onMouseDown={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onMouseUp={handleLongPressEnd}
                              onMouseLeave={handleLongPressEnd}
                              style={{
                                background: isActive 
                                  ? 'linear-gradient(145deg, #10b981, #059669)' 
                                  : 'white',
                                padding: '0.5rem',
                                borderRadius: '4px',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                border: 'none',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                                touchAction: 'manipulation',
                                position: 'relative',
                                zIndex: 2
                              }}
                            >
                              {/* 星マーク（右上） */}
                              {user && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '0.125rem',
                                    right: '0.125rem',
                                    fontSize: isMobile ? '0.75rem' : '0.875rem',
                                    zIndex: 10,
                                    userSelect: 'none',
                                    pointerEvents: 'none',
                                    color: isFavorite ? '#fbbf24' : '#9ca3af',
                                    textShadow: isFavorite ? '0 0 2px rgba(251, 191, 36, 0.5)' : 'none',
                                    filter: isFavorite ? 'drop-shadow(0 0 1px rgba(251, 191, 36, 0.8))' : 'none'
                                  }}
                                >
                                  {isFavorite ? '★' : '☆'}
                                </div>
                              )}
                              <SlangAlignedReading
                                text={word.chinese}
                                meaningHint={word.japanese}
                                showVariesNote={false}
                                className="home-card-reading"
                              />
                              <span className="home-card-ja">{word.japanese}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="home-word-grid" style={{ 
                        display: 'grid', 
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', 
                        gap: '0.5rem',
                        marginBottom: '0.5rem'
                      }}>
                        {group.words.slice(6, 9).map((word, wIdx) => {
                          const isActive = !isLearningMode && activeWordId === word.chinese;
                          // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                          const categoryId = selectedNoteCategory || currentCategory?.id || '';
                          const favoriteKey = `${categoryId}:${word.chinese}`;
                          const isFavorite = favorites.has(favoriteKey);
                          return (
                            <button
                              key={wIdx}
                              data-active={isActive ? 'true' : 'false'}
                              onClick={(e) => {
                                // 長押しが完了していた場合は通常クリックを防ぐ
                                if (longPressCompletedRef.current) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  return;
                                }
                                // 通常クリックの場合は音声を再生
                                e.preventDefault();
                                e.stopPropagation();
                                handleWordClick(word);
                              }}
                              onTouchStart={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onTouchEnd={handleLongPressEnd}
                              onTouchCancel={handleLongPressEnd}
                              onMouseDown={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onMouseUp={handleLongPressEnd}
                              onMouseLeave={handleLongPressEnd}
                              style={{
                                background: isActive 
                                  ? 'linear-gradient(145deg, #10b981, #059669)' 
                                  : 'white',
                                padding: '0.5rem',
                                borderRadius: '4px',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                border: 'none',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                                touchAction: 'manipulation',
                                position: 'relative',
                                zIndex: 2
                              }}
                            >
                              {/* 星マーク（右上） */}
                              {user && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '0.125rem',
                                    right: '0.125rem',
                                    fontSize: isMobile ? '0.75rem' : '0.875rem',
                                    zIndex: 10,
                                    userSelect: 'none',
                                    pointerEvents: 'none',
                                    color: isFavorite ? '#fbbf24' : '#9ca3af',
                                    textShadow: isFavorite ? '0 0 2px rgba(251, 191, 36, 0.5)' : 'none',
                                    filter: isFavorite ? 'drop-shadow(0 0 1px rgba(251, 191, 36, 0.8))' : 'none'
                                  }}
                                >
                                  {isFavorite ? '★' : '☆'}
                                </div>
                              )}
                              <SlangAlignedReading
                                text={word.chinese}
                                meaningHint={word.japanese}
                                showVariesNote={false}
                                className="home-card-reading"
                              />
                              <span className="home-card-ja">{word.japanese}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="home-word-grid" style={{ 
                        display: 'grid', 
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', 
                        gap: '0.5rem',
                        marginBottom: '0.5rem'
                      }}>
                        {group.words.slice(9).map((word, wIdx) => {
                          const isActive = !isLearningMode && activeWordId === word.chinese;
                          // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                          const categoryId = selectedNoteCategory || currentCategory?.id || '';
                          const favoriteKey = `${categoryId}:${word.chinese}`;
                          const isFavorite = favorites.has(favoriteKey);
                          return (
                            <button
                              key={wIdx}
                              data-active={isActive ? 'true' : 'false'}
                              onClick={(e) => {
                                // 長押しが完了していた場合は通常クリックを防ぐ
                                if (longPressCompletedRef.current) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  return;
                                }
                                // 通常クリックの場合は音声を再生
                                e.preventDefault();
                                e.stopPropagation();
                                handleWordClick(word);
                              }}
                              onTouchStart={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onTouchEnd={handleLongPressEnd}
                              onTouchCancel={handleLongPressEnd}
                              onMouseDown={(e) => {
                                // noteカテゴリーが選択されている場合はselectedNoteCategoryを使用、それ以外はcurrentCategory.idを使用
                                const categoryId = selectedNoteCategory || currentCategory?.id || '';
                                handleLongPressStart(word, categoryId, e);
                              }}
                              onMouseUp={handleLongPressEnd}
                              onMouseLeave={handleLongPressEnd}
                              style={{
                                background: isActive 
                                  ? 'linear-gradient(145deg, #10b981, #059669)' 
                                  : 'white',
                                padding: '0.5rem',
                                borderRadius: '4px',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                border: 'none',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                                touchAction: 'manipulation',
                                position: 'relative',
                                zIndex: 2
                              }}
                            >
                              {/* 星マーク（右上） */}
                              {user && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '0.125rem',
                                    right: '0.125rem',
                                    fontSize: isMobile ? '0.75rem' : '0.875rem',
                                    zIndex: 10,
                                    userSelect: 'none',
                                    pointerEvents: 'none',
                                    color: isFavorite ? '#fbbf24' : '#9ca3af',
                                    textShadow: isFavorite ? '0 0 2px rgba(251, 191, 36, 0.5)' : 'none',
                                    filter: isFavorite ? 'drop-shadow(0 0 1px rgba(251, 191, 36, 0.8))' : 'none'
                                  }}
                                >
                                  {isFavorite ? '★' : '☆'}
                                </div>
                              )}
                              <SlangAlignedReading
                                text={word.chinese}
                                meaningHint={word.japanese}
                                showVariesNote={false}
                                className="home-card-reading"
                              />
                              <span className="home-card-ja">{word.japanese}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
                );
              })}
            </div>
          )}
          {/* 通常の単語ボタングリッド */}
          {currentWords.length > 0 && (
            <div className="home-word-grid slot-dict" style={{ 
              display: 'grid', 
              gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', 
              gap: '0.5rem',
              marginBottom: '1.5rem'
            }}>
              {currentWords.map((word, idx) => {
                const isActive = !isLearningMode && activeWordId === word.chinese;
                // categoryIdの取得: お気に入り画面、noteカテゴリー、通常カテゴリーの順で優先
                const originalCategoryId = selectedCategory === 'favorites' 
                  ? (favoriteWordCategoryMapRef.current.get(word.chinese) || '')
                  : selectedNoteCategory 
                  ? selectedNoteCategory 
                  : (currentCategory?.id || '');
                const favoriteKey = `${originalCategoryId}:${word.chinese}`;
                const isFavorite = favorites.has(favoriteKey);
                return (
                <button
                  key={idx}
                  data-active={isActive ? 'true' : 'false'}
                  onClick={(e) => {
                    // 長押しが完了していた場合は通常クリックを防ぐ
                    if (longPressCompletedRef.current) {
                      e.preventDefault();
                      e.stopPropagation();
                      return;
                    }
                    // 通常クリックの場合は音声を再生
                    e.preventDefault();
                    e.stopPropagation();
                    handleWordClick(word);
                  }}
                  onTouchStart={(e) => {
                    // categoryIdの取得: お気に入り画面、noteカテゴリー、通常カテゴリーの順で優先
                    const categoryId = selectedCategory === 'favorites' 
                      ? (favoriteWordCategoryMapRef.current.get(word.chinese) || '')
                      : selectedNoteCategory 
                      ? selectedNoteCategory 
                      : (currentCategory?.id || '');
                    handleLongPressStart(word, categoryId, e);
                  }}
                  onTouchEnd={handleLongPressEnd}
                  onTouchCancel={handleLongPressEnd}
                  style={{
                    background: isActive 
                      ? 'linear-gradient(145deg, #10b981, #059669)' 
                      : 'linear-gradient(145deg, #ffffff, #f5f5f7)',
                    padding: isMobile ? '1rem' : '1.25rem',
                    borderRadius: '16px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)',
                    height: isMobile ? '110px' : '140px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    border: '1px solid rgba(0,0,0,0.06)',
                    cursor: 'pointer',
                    pointerEvents: 'auto',
                    touchAction: 'manipulation',
                    position: 'relative',
                    zIndex: 2,
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    transform: 'scale(1)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'scale(1.03) translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.9)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'scale(1)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)';
                    handleLongPressEnd(e);
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.transform = 'scale(0.98)';
                    // categoryIdの取得: お気に入り画面、noteカテゴリー、通常カテゴリーの順で優先
                    const categoryId = selectedCategory === 'favorites' 
                      ? (favoriteWordCategoryMapRef.current.get(word.chinese) || '')
                      : selectedNoteCategory 
                      ? selectedNoteCategory 
                      : (currentCategory?.id || '');
                    handleLongPressStart(word, categoryId, e);
                  }}
                  onMouseUp={(e) => {
                    e.currentTarget.style.transform = 'scale(1.03) translateY(-2px)';
                    handleLongPressEnd(e);
                  }}
                >
                  {/* 星マーク（右上） */}
                  {user && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '0.25rem',
                        right: '0.25rem',
                        fontSize: isMobile ? '0.875rem' : '1rem',
                        zIndex: 10,
                        userSelect: 'none',
                        pointerEvents: 'none',
                        color: isFavorite ? '#fbbf24' : '#9ca3af',
                        textShadow: isFavorite ? '0 0 2px rgba(251, 191, 36, 0.5)' : 'none',
                        filter: isFavorite ? 'drop-shadow(0 0 1px rgba(251, 191, 36, 0.8))' : 'none'
                      }}
                    >
                      {isFavorite ? '★' : '☆'}
                    </div>
                  )}
                  <SlangAlignedReading
                    text={word.chinese}
                    meaningHint={word.japanese}
                    showVariesNote={false}
                    className="home-card-reading"
                  />
                  <span className="home-card-ja">{word.japanese}</span>
                </button>
                );
              })}
            </div>
          )}

          <div className="slot-dict home-dict-end" />

          <GeoHomeFaq />

        {/* フッター（デザイン踏襲） */}
        <footer className="slot-footer" style={{ padding: isMobile ? '1.5rem' : '2rem', color: '#4b5563', marginTop: '3rem' }}>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '0.75rem',
            fontSize: isMobile ? '0.85rem' : '0.95rem',
            alignItems: 'center'
          }}>
            <a href="/cantonese" style={{ 
              textDecoration: 'underline', 
              color: '#3b82f6'
            }}>カントン語（広東語）ってなに？</a>
            <span style={{ color: '#9ca3af' }}>·</span>
            <a href="/about" style={{ 
              textDecoration: 'underline', 
              color: '#3b82f6',
              fontWeight: '500'
            }}>カントン語音れんって何？</a>
            <span style={{ color: '#9ca3af' }}>·</span>
            <a href="https://x.com/cantonese_slang" target="_blank" rel="noopener noreferrer" style={{
              textDecoration: 'underline',
              color: '#3b82f6'
            }}>X (Twitter)</a>
            <span style={{ color: '#9ca3af' }}>·</span>
            <a href="/updates" style={{ 
              textDecoration: 'underline', 
              color: '#3b82f6' 
            }}>更新情報</a>
            <span style={{ color: '#9ca3af' }}>·</span>
            <a href="/faq" style={{ 
              textDecoration: 'underline', 
              color: '#3b82f6' 
            }}>FAQ</a>
            <span style={{ color: '#9ca3af' }}>·</span>
            <a href="/contact" style={{ 
              textDecoration: 'underline', 
              color: '#3b82f6' 
            }}>お問い合わせ</a>
            <span style={{ color: '#9ca3af' }}>·</span>
            <a href="/legal/terms" style={{ 
              textDecoration: 'underline', 
              color: '#3b82f6' 
            }}>利用規約</a>
          </div>
          <div style={{ marginTop: '0.75rem', textAlign: 'center', fontSize: isMobile ? '0.8rem' : '0.9rem', color: '#6b7280' }}>
            © 2024 LIFESUPPORT(HK)  All Right Reserved.
          </div>
        </footer>
        </div>

        {/* 料金モーダル */}
        {showPricingModal && selectedPlan && (
          <div 
            onClick={(e) => {
              // 外側をクリックした場合はモーダルを閉じる
              if (e.target === e.currentTarget) {
                setShowPricingModal(false);
                setSelectedPlan(null);
                setIsDowngrade(false);
                setUpgradeNotice('');
              }
            }}
            onTouchMove={(e) => {
              // モーダル外のタッチスクロールを防ぐ
              if (e.target === e.currentTarget) {
                e.preventDefault();
              }
            }}
            style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10001,
            padding: '1rem',
            overflow: 'hidden',
            touchAction: 'manipulation'
          }}>
            <div 
              onClick={(e) => e.stopPropagation()}
              style={{
              backgroundColor: 'white',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '500px',
              maxHeight: isMobile ? '90vh' : '85vh',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              // PC版でも確実に高さを制限（すべてのプランでスクロール可能にする）
              height: isMobile ? 'auto' : '85vh'
            }}>
              {/* ヘッダー */}
              <div style={{
                padding: '1.5rem',
                borderBottom: '1px solid #e5e7eb',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: selectedPlan === 'free'
                  ? 'linear-gradient(145deg, #d4a574 0%, #cd7f32 50%, #a85f1f 100%)'
                  : selectedPlan === 'subscription' 
                  ? 'linear-gradient(145deg, #e8e8e8 0%, #c0c0c0 50%, #a8a8a8 100%)' 
                  : 'linear-gradient(145deg, #ffe066 0%, #ffd700 50%, #ffb700 100%)',
                flexShrink: 0
              }}>
                <h2 style={{
                  fontSize: '1.5rem',
                  fontWeight: 'bold',
                  margin: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  textShadow: '0 1px 2px rgba(255,255,255,0.5)'
                }}>
                  <span style={{ fontSize: '2rem', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))' }}>
                    {selectedPlan === 'free' ? '🥉' : selectedPlan === 'subscription' ? '🥈' : '🏆'}
                  </span>
                  <span>
                    {selectedPlan === 'free' ? 'ブロンズ会員' : selectedPlan === 'subscription' ? 'シルバー会員' : 'ゴールド会員'}
                  </span>
                </h2>
                <button
                  onClick={() => {
                    setShowPricingModal(false);
                    setSelectedPlan(null);
                    setIsDowngrade(false);
                    setUpgradeNotice('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '1.5rem',
                    cursor: 'pointer',
                    color: '#6b7280'
                  }}
                >
                  ×
                </button>
              </div>
              {upgradeNotice && (
                <div style={{
                  margin: '0 1.5rem 0.75rem',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  background: '#fff7ed',
                  color: '#9a3412',
                  fontSize: '0.95rem',
                  fontWeight: 600,
                  lineHeight: 1.5,
                }}>
                  {upgradeNotice}
                </div>
              )}

              {/* コンテンツ（スクロール可能） */}
              <div style={{ 
                position: 'relative',
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column'
              }}>
                {/* 上スクロールインジケーター */}
                {showPricingModalTopArrow && (
                  <div style={{
                    position: 'absolute',
                    top: '0.5rem',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 10,
                    fontSize: '1.5rem',
                    opacity: 0.7,
                    pointerEvents: 'none',
                    textShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    color: '#6b7280'
                  }}>
                    ↑
                  </div>
                )}
                
                {/* 下スクロールインジケーター */}
                {showPricingModalBottomArrow && (
                  <div style={{
                    position: 'absolute',
                    bottom: '0.5rem',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 10,
                    fontSize: '1.5rem',
                    opacity: 0.7,
                    pointerEvents: 'none',
                    textShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    color: '#6b7280'
                  }}>
                    ↓
                  </div>
                )}
                
                <div 
                  ref={pricingModalScrollRef}
                  onScroll={() => {
                    if (pricingModalScrollRef.current) {
                      const { scrollTop, scrollHeight, clientHeight } = pricingModalScrollRef.current;
                      const canScroll = scrollHeight > clientHeight;
                      const isAtTop = scrollTop <= 10;
                      const isAtBottom = scrollTop >= scrollHeight - clientHeight - 10;
                      
                      if (canScroll) {
                        setShowPricingModalTopArrow(!isAtTop);
                        setShowPricingModalBottomArrow(!isAtBottom);
                      } else {
                        setShowPricingModalTopArrow(false);
                        setShowPricingModalBottomArrow(false);
                      }
                    }
                  }}
                  style={{ 
                    padding: '1.5rem',
                    overflowY: 'auto',
                    overflowX: 'hidden',
                    flex: 1,
                    minHeight: 0,
                    WebkitOverflowScrolling: 'touch',
                    paddingTop: showPricingModalTopArrow ? '2rem' : '1.5rem',
                    paddingBottom: showPricingModalBottomArrow ? '2rem' : '1.5rem',
                    transition: 'padding 0.3s ease',
                    // PC版でも確実にスクロール可能にするためのスタイル
                    maxHeight: '100%',
                    height: '100%'
                  }}
                >
                {/* 価格 */}
                <div style={{
                  textAlign: 'center',
                  marginBottom: '2rem'
                }}>
                  <div style={{
                    fontSize: '3rem',
                    fontWeight: 'bold',
                    color: selectedPlan === 'free' 
                      ? '#a85f1f'
                      : selectedPlan === 'subscription' 
                      ? '#6b7280' 
                      : '#d97706',
                    textShadow: selectedPlan === 'free'
                      ? '0 2px 4px rgba(0,0,0,0.1)'
                      : selectedPlan === 'subscription' 
                      ? '0 2px 4px rgba(0,0,0,0.1)' 
                      : '0 2px 4px rgba(255,215,0,0.3)'
                  }}>
                    {selectedPlan === 'free' ? '無料' : selectedPlan === 'subscription' ? (selectedCurrency === 'hkd' ? 'HK$100' : '¥1,980') : (selectedCurrency === 'hkd' ? 'HK$1,000' : '¥19,800')}
                  </div>
                  <div style={{
                    fontSize: '1rem',
                    color: '#6b7280',
                    marginTop: '0.5rem'
                  }}>
                    {selectedPlan === 'free' 
                      ? '（お気に入り6個・発音チェック1日5回まで）' 
                      : selectedPlan === 'subscription' 
                      ? '月額（自動更新）' 
                      : '年額（自動更新）'}
                  </div>
                </div>

                {/* 特典 */}
                <div style={{ marginBottom: '2rem' }}>
                  <h3 style={{
                    fontSize: '1.125rem',
                    fontWeight: '600',
                    marginBottom: '1rem',
                    color: '#374151'
                  }}>特典</h3>
                  <ul style={{
                    listStyle: 'none',
                    padding: 0,
                    margin: 0
                  }}>
                    {(selectedPlan === 'free' 
                      ? ['基本カテゴリーの単語へアクセス', 'お気に入り6個まで', '発音チェック 1日5回まで（テスト不可）', '発音チェックゲーム']
                      : ['お気に入り無制限', '発音チェック・10項目テスト 無制限', 'モード切り替え (ノーマルモード・学習)', 'note 教科書自動更新', 'テキストOCR', '発音チェックゲーム', '全カテゴリーの単語へアクセス', '音声速度調整', '広告なし']
                    ).map((benefit, idx) => (
                      <li key={idx} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        marginBottom: '0.5rem',
                        backgroundColor: '#f9fafb',
                        borderRadius: '8px'
                      }}>
                        <span style={{ color: '#10b981', fontSize: '1.25rem' }}>✓</span>
                        <span style={{ color: '#1f2937' }}>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 通貨選択（有料プランのみ） */}
                {selectedPlan !== 'free' && (
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h3 style={{
                      fontSize: '1rem',
                      fontWeight: '600',
                      marginBottom: '0.75rem',
                      color: '#374151'
                    }}>通貨選択</h3>
                    <div style={{
                      display: 'flex',
                      gap: '0.5rem'
                    }}>
                      <button
                        onClick={() => setSelectedCurrency('jpy')}
                        style={{
                          flex: 1,
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: selectedCurrency === 'jpy' ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                          backgroundColor: selectedCurrency === 'jpy' ? '#eff6ff' : '#ffffff',
                          color: selectedCurrency === 'jpy' ? '#3b82f6' : '#6b7280',
                          fontWeight: selectedCurrency === 'jpy' ? '600' : '400',
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                      >
                        ¥ JPY（{selectedPlan === 'subscription' ? '¥1,980' : '¥19,800'}）
                      </button>
                      <button
                        onClick={() => setSelectedCurrency('hkd')}
                        style={{
                          flex: 1,
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: selectedCurrency === 'hkd' ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                          backgroundColor: selectedCurrency === 'hkd' ? '#eff6ff' : '#ffffff',
                          color: selectedCurrency === 'hkd' ? '#3b82f6' : '#6b7280',
                          fontWeight: selectedCurrency === 'hkd' ? '600' : '400',
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                      >
                        HK$ HKD（{selectedPlan === 'subscription' ? 'HK$100' : 'HK$1,000'}）
                      </button>
                    </div>
                  </div>
                )}

                {/* クーポンコード入力（有料プランのみ） */}
                {selectedPlan !== 'free' && (
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h3 style={{
                      fontSize: '1rem',
                      fontWeight: '600',
                      marginBottom: '0.75rem',
                      color: '#374151'
                    }}>クーポンコード（任意）</h3>
                    <input
                      type="text"
                      placeholder="クーポンコードを入力"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.trim().toUpperCase())}
                      style={{
                        width: '100%',
                        padding: '0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #e5e7eb',
                        fontSize: '1rem',
                        outline: 'none',
                        transition: 'border-color 0.2s'
                      }}
                      onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                      onBlur={(e) => e.target.style.borderColor = '#e5e7eb'}
                    />
                    <p style={{
                      fontSize: '0.75rem',
                      color: '#9ca3af',
                      marginTop: '0.5rem'
                    }}>
                      テスター用やキャンペーン用のクーポンコードをお持ちの場合は入力してください
                    </p>
                  </div>
                )}
                </div>

              </div>
              
              {/* フッター（ボタンエリア - 固定） */}
              <div style={{
                padding: '1.5rem',
                borderTop: '1px solid #e5e7eb',
                flexShrink: 0
              }}>
                <button
                  onClick={() => handleStripeCheckout(selectedPlan)}
                  style={{
                    width: '100%',
                    padding: '1rem',
                    background: selectedPlan === 'free'
                      ? 'linear-gradient(145deg, #d4a574 0%, #cd7f32 50%, #a85f1f 100%)'
                      : selectedPlan === 'subscription' 
                      ? 'linear-gradient(145deg, #e8e8e8 0%, #c0c0c0 50%, #a8a8a8 100%)' 
                      : 'linear-gradient(145deg, #ffe066 0%, #ffd700 50%, #ffb700 100%)',
                    color: '#1f2937',
                    border: 'none',
                    borderRadius: '12px',
                    fontSize: '1.125rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    transition: 'all 0.3s',
                    boxShadow: selectedPlan === 'free'
                      ? '0 4px 12px rgba(205,127,50,0.4), inset 0 1px 0 rgba(255,255,255,0.3)'
                      : selectedPlan === 'subscription' 
                      ? '0 4px 12px rgba(192,192,192,0.4), inset 0 1px 0 rgba(255,255,255,0.4)' 
                      : '0 4px 12px rgba(255,215,0,0.5), inset 0 1px 0 rgba(255,255,255,0.4)',
                    textShadow: '0 1px 2px rgba(255,255,255,0.5)'
                  }}
                >
                  {isDowngrade ? '今すぐダウングレード' : '今すぐアップグレード'}
                </button>

                <div style={{
                  marginTop: '1rem',
                  textAlign: 'center',
                  fontSize: '0.75rem',
                  color: '#9ca3af'
                }}>
                  {selectedPlan === 'free'
                    ? 'お気に入りは6個まで・発音チェックは1日5回までです'
                    : selectedPlan === 'subscription' 
                    ? 'いつでもキャンセル可能です' 
                    : '年間一括でお得にご利用いただけます'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* iOS風カテゴリーピッカーモーダル */}
        {showCategoryPicker && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowCategoryPicker(false);
              }
            }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 10000,
              backgroundColor: 'rgba(0,0,0,0.5)',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              pointerEvents: 'auto',
              touchAction: isMobile ? 'manipulation' : 'auto' // PCではautoにしてスクロールを有効化
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '500px',
                backgroundColor: 'white',
                borderTopLeftRadius: '20px',
                borderTopRightRadius: '20px',
                paddingBottom: 'env(safe-area-inset-bottom)',
                maxHeight: '80vh',
                display: 'flex',
                flexDirection: 'column',
                pointerEvents: 'auto',
                touchAction: isMobile ? 'pan-y' : 'auto', // PCではautoにしてスクロールを有効化
                transform: 'translateZ(0)',
                willChange: 'transform'
              }}
            >
              {/* ヘッダー */}
              <div style={{
                padding: '1rem',
                borderBottom: '1px solid #e5e7eb',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <h3 style={{
                  margin: 0,
                  fontSize: '1.125rem',
                  fontWeight: '600',
                  color: '#111827'
                }}>カテゴリーを選択</h3>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    console.log('✅ 完了ボタンクリック:', { currentDefaultCategoryId: defaultCategoryId });
                    // 現在選択中のdefaultCategoryIdを保存（スクロール位置の計算に頼らない）
                    if (defaultCategoryId) {
                      handleDefaultCategoryChange(defaultCategoryId);
                      } else {
                      console.warn('⚠️ defaultCategoryIdが設定されていません');
                      setShowCategoryPicker(false);
                    }
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '1.25rem',
                    cursor: 'pointer',
                    color: '#3b82f6',
                    fontWeight: '600'
                  }}
                >
                  完了
                </button>
              </div>

              {/* カテゴリーリスト */}
              <div style={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column'
              }}>
                <div
                  ref={categoryPickerScrollRef}
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    overflowX: 'hidden',
                    padding: '0.75rem 0',
                    margin: 0,
                    WebkitOverflowScrolling: 'touch',
                    scrollbarWidth: isMobile ? 'none' : 'thin',
                    msOverflowStyle: isMobile ? 'none' : undefined,
                    touchAction: 'pan-y'
                  }}
                  onWheel={(event) => event.stopPropagation()}
                  onTouchStart={(event) => event.stopPropagation()}
                  onTouchMove={(event) => event.stopPropagation()}
                    >
                  {selectableCategories.map((category, index) => {
                    const isSelected = category.id === defaultCategoryId;
                    const isLastItem = index === selectableCategories.length - 1;
                    return (
                      <button
                        key={category.id}
                        data-category-id={category.id}
                        type="button"
            onClick={(e) => {
                          e.preventDefault();
                e.stopPropagation();
                          setDefaultCategoryId(category.id);
              }}
              style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: isMobile ? '0.85rem 1.5rem' : '1rem 1.75rem',
                          background: isSelected ? 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)' : 'transparent',
                          color: isSelected ? '#1d4ed8' : '#1f2937',
                          fontWeight: isSelected ? 600 : 500,
                          fontSize: isMobile ? '1rem' : '1.05rem',
                    border: 'none',
                          borderBottom: isLastItem ? 'none' : '1px solid #f3f4f6',
                          outline: 'none',
                    cursor: 'pointer',
                          transition: 'background 0.2s ease, color 0.2s ease'
                  }}
                >
                        {category.name}
                </button>
                    );
                  })}
              </div>
                    <div style={{
                  padding: '0.75rem 1.5rem 1rem',
                          color: '#9ca3af',
                  fontSize: '0.75rem',
                  textAlign: 'center'
                        }}>
                  スクロールしてカテゴリーを選び、「完了」を押すと保存されます
                        </div>
                    </div>
                  </div>
                          </div>
                        )}
        <SettingsPortal
          isMobile={isMobile}
          showSettings={showSettings}
          user={user}
          onCloseSettings={closeSettingsPanel}
          onLogout={handleLogout}
          membershipType={membershipType}
          handleMembershipChange={handleMembershipChange}
          getMembershipIcon={getMembershipIcon}
          getMembershipLabel={getMembershipLabel}
          isClickSoundEnabled={isClickSoundEnabled}
          toggleClickSound={toggleClickSound}
          isLearningMode={isLearningMode}
          toggleLearningMode={toggleLearningMode}
          categories={categories}
          defaultCategoryId={defaultCategoryId}
          isSavingDefaultCategory={isSavingDefaultCategory}
          openCategoryPicker={openCategoryPicker}
          interpreterCantoneseVoice={interpreterCantoneseVoice}
          interpreterMandarinVoice={interpreterMandarinVoice}
          onInterpreterVoiceChange={handleInterpreterVoiceChange}
          isSavingCantoneseVoice={isSavingCantoneseVoice}
          isSavingMandarinVoice={isSavingMandarinVoice}
          isEditingUsername={isEditingUsername}
          usernameError={usernameError}
          newUsername={newUsername}
          onEditUsernameStart={startEditingUsername}
          onUsernameChange={handleUsernameInputChange}
          onUsernameCancel={cancelUsernameEdit}
          onUsernameSave={handleUsernameChange}
          showPasswordChange={showPasswordChange}
          onTogglePasswordForm={togglePasswordForm}
          passwordError={passwordError}
          passwordSuccess={passwordSuccess}
          newPassword={newPassword}
          confirmPassword={confirmPassword}
          onPasswordInputChange={handlePasswordInputChange}
          showNewPassword={showNewPassword}
          toggleNewPasswordVisibility={toggleNewPasswordVisibility}
          showConfirmPassword={showConfirmPassword}
          toggleConfirmPasswordVisibility={toggleConfirmPasswordVisibility}
          onPasswordSubmit={handlePasswordChange}
          onPasswordCancel={cancelPasswordChange}
          loadingDebugInfo={loadingDebugInfo}
          debugInfo={debugInfo}
          showPricingModal={showPricingModal}
          selectedPlan={selectedPlan}
          onClosePricingModal={closePricingModal}
          isDowngrade={isDowngrade}
          handleStripeCheckout={handleStripeCheckout}
          pricingModalScrollRef={pricingModalScrollRef}
          showPricingModalTopArrow={showPricingModalTopArrow}
          showPricingModalBottomArrow={showPricingModalBottomArrow}
          setShowPricingModalTopArrow={setShowPricingModalTopArrow}
          setShowPricingModalBottomArrow={setShowPricingModalBottomArrow}
          selectedCurrency={selectedCurrency}
          onCurrencyChange={handleCurrencyChange}
        />



      </div>
      {!isHiddenMode && <TeacherMailFloat user={user} />}
      {isHiddenMode && (
        <InterpreterDirectionFloat
          direction={interpreterDirection}
          language={translationLanguage}
          onToggle={handleInterpreterDirectionToggle}
        />
      )}
    </div>
  );
}