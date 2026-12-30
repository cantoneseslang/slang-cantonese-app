/**
 * ⚠️ 重要：このファイルは重要なページコンテンツを含みます
 * 
 * このファイルは意図しない変更を防ぐため保護されています。
 * マージや自動修正時には注意が必要です。
 * 
 * 変更する場合は必ず以下を確認してください：
 * - 変更内容が正しいか
 * - 他のページとの整合性が保たれているか
 * - 過去のコミット履歴で意図しない変更が入っていないか
 * 
 * このファイルを簡易版に戻したり、内容を削除しないでください。
 */

import Link from 'next/link';
import SubpageFrame, { FeatCheck } from '@/components/SubpageFrame';
import { CATALOG_WORD_COUNT } from '@/lib/catalog-word-count';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: '運営者情報',
  description: 'スラング式カントン語音れんの運営者情報です。広東語の発音、粵拼、スラング式カタカナ、日本語翻訳の使い方を案内します。',
  path: '/about',
});

const FEATURES = [
  'ボタンを押すだけで発音を確認できます',
  'ただ発音するだけでなく、学習に役立つ情報を提供します',
  'シーンに応じた複数表現の提案や検索も可能です',
  '入力テキストの発音（粵拼/カタカナ）を再生して確認できます',
  '音声練習用に音声再生スピードの変更可能です',
  'noteと連携し、教材となるボタンがどんどん追加されていきます',
];

export default function AboutPage() {
  return (
    <SubpageFrame path="/about">
      <h1>ようこそ！</h1>
      <p className="sub-lead">広東語初心の方へ！ようこそスラング式カントン語音れんへ！</p>
      <div className="feat-list">
        {FEATURES.map((item) => (
          <div className="feat-card" key={item}>
            <FeatCheck />
            <span>{item}</span>
          </div>
        ))}
      </div>
      <div className="callout-dark">
        <h2>スラング先生考案!カントン語音れん☝️(全{CATALOG_WORD_COUNT}単語)収録！</h2>
        <p>広東語の漢字の意味・発音を調べたい時は入力欄に広東語を入れて「広東語発音」を押してください</p>
        <p>日本語から広東語の文章・意味・発音を調べたい時は入力欄に日本語を入れて「日訳+広東語発音」を押してください</p>
        <p>ジャンル分け(トータル45ジャンル収録)は右側で押して切り替えを行なってください</p>
      </div>
      <h2>粵拼とは</h2>
      <p>香港語言學學會粵語拼音方案、略称粵拼 (えつぴん、Jyutping)</p>
      <p>近年香港で最も使用されている香港語言学学会（LSHK）によって制定された数字とアルファベットを用いた声調表記法です。</p>
      <h2>スラング式カタカナとは</h2>
      <p>広東語未学習者、初心者の日本語話者に容易に発音できる様に制作した独自変換ルールに則った表記法です。</p>
      <p>スラング式カタカナ変換表必要な方はページ最下部のリンクよりダウンロードください(商用/転載は禁止としております)</p>
      <h2>注意事項</h2>
      <ul>
        <li>多音時の場合、複数声調およびカタカナに()が表示されます。</li>
        <li>変調は考慮されていない発音記号が表示されます。</li>
        <li>広東語特有の表現でgoogle翻訳が正確でない場合があります。</li>
      </ul>
      <div className="iso-box">
        <p>この文書に記載されている繁体字は、国際標準の『ISO/IEC 10646-1:2000』および『香港補助文字セット – 2001』（Hong Kong Supplementary Character Set – 2001）に含まれる全ての漢字、合計29,145個を含んでいます。</p>
      </div>
      <p>それでは早速「カントン語音れん」を始めてみましょう！</p>
      <div className="sub-cta-row">
        <Link className="pill-cta" href="/">カントン語音れんを始める</Link>
      </div>
    </SubpageFrame>
  );
}

