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

import SubpageFrame from '@/components/SubpageFrame';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: '広東語（粵語）とは',
  description: '広東語（粵語・廣東話）の概要です。香港や広東で使われる言葉として、標準中国語との違いや使われる地域を説明します。',
  path: '/cantonese',
});

export default function CantoneseIntroPage() {

  return (
    <SubpageFrame path="/cantonese">
      <h1>カントン語（広東語）ってなに？</h1>

      <section>
        <p>
          広東語（カントン語）は、主に中国南部の広東省、香港、マカオで話されている言語です。また、世界各地のチャイナタウン（特に北米や東南アジア）でも広く使われています。
        </p>
        <p>
          中国には多様な言語（方言）が存在しますが、広東語はその中でも主要なものの一つで、言語学的には「粵語（えつご）」と呼ばれます。
        </p>
        <p>
          「中国語の方言」と呼ばれることもありますが、日本語の「大阪弁・東北弁」といった方言のイメージとは大きく異なり、標準中国語とは発音体系や使う文字が異なります。
        </p>
      </section>

      <section>
        <h2>1. 「標準中国語」と「広東語」はどう違う？</h2>
        <p>
          中国には、広東語のほかにも上海語など、お互いに会話が成り立たないほど異なる多くの「言語（または方言）」が存在します。
        </p>
        <p>
          そこで、中国全土のどこでも通じる「共通語」として定められたのが、標準中国語である「普通話 (pǔtōnghuà)」（プートンファ）です。
        </p>
        
        <div>
          <h3>• 普通話（プートンファ）とは？</h3>
          <ul>
            <li>中国の「公用語」「標準語」です。</li>
            <li>北京の言葉がベースになっており、英語では「マンダリン」と呼ばれます。</li>
            <li>学校教育やテレビのニュースなどで使われる、国全体の共通語の役割を持っています。</li>
          </ul>
          
          <h3>• 広東語（カントンご）とは？</h3>
          <ul>
            <li>広東省や香港、マカオなどで伝統的に使われてきた、地域独自の言語です。</li>
          </ul>
        </div>

        <h3>「方言」だけど「会話が通じない」</h3>
        <p>
          広東語は「中国語の方言」と呼ばれることがありますが、私たちがイメージする日本語の「標準語と大阪弁」のような関係とはまったく違います。
        </p>
        <p>
          広東語と普通話は、発音や文法、使う単語が大きく異なるため、広東語しか話せない人と普通話しか話せない人が、それぞれの言葉で会話をすることはほぼできません。
        </p>
        <p>
          例えるなら、「日本語と韓国語」あるいは「スペイン語とイタリア語」くらいの違いがある、と考えると分かりやすいかもしれません。
        </p>
        <p>
          このように、実際には「外国語」に近いほど大きな違いがあるため、広東語は単なる「方言」ではなく、普通話とは別の独立した「言語」である、と考える人も多くいます。
        </p>
      </section>

      <section>
        <h2>2. 使う漢字の違い</h2>
        <p>
          もう一つの大きな違いに、使われる漢字があります。
        </p>
        <ul>
          <li><strong>広東語（香港・マカオなど）:</strong> 繁体字（はんたいじ）を使います。これは画数が多く、伝統的な字形を保っています。</li>
          <li><strong>標準中国語（中国大陸）:</strong> 簡体字（かんたいじ）を使います。これは1950年代以降に、読み書きを容易にするために画数を減らして簡略化された文字です。</li>
        </ul>
        <p>
          例えば、「広東語」をそれぞれの文字で書くと以下のようになります。
        </p>
        <div className="hanzi-ex">
          <div className="hanzi-card"><div className="hx-label">例 1</div><div className="hx-jp">（日本語）学習</div><div className="hx-arrow">→</div><div className="hx-hk" lang="zh-Hant">學習</div><div className="hx-label">（広東語）</div><div className="hx-arrow">→</div><div className="hx-cn">学习</div><div className="hx-label">（中国語）</div></div>
          <div className="hanzi-card"><div className="hx-label">例 2</div><div className="hx-jp">（日本語）中国</div><div className="hx-arrow">→</div><div className="hx-hk" lang="zh-Hant">中國</div><div className="hx-label">（広東語）</div><div className="hx-arrow">→</div><div className="hx-cn">中国</div><div className="hx-label">（中国語）</div></div>
          <div className="hanzi-card"><div className="hx-label">例 3</div><div className="hx-jp">（日本語）身体</div><div className="hx-arrow">→</div><div className="hx-hk" lang="zh-Hant">身體</div><div className="hx-label">（広東語）</div><div className="hx-arrow">→</div><div className="hx-cn">身体</div><div className="hx-label">（中国語）</div></div>
        </div>
        <p>
          このように、広東語は標準中国語とは異なる発音体系と、場合によっては異なる文字（繁体字）を持つ、独自の言語文化なのです。
        </p>
      </section>

      <section>
        <p>
          ここまで読んでいただいた方は、きっと広東語に興味をお持ちの方。 まずは本アプリ「カントン語音れん」の使い方をみてみましょう。
        </p>
        <div className="sub-cta-row">
          <a className="pill-cta" href="/about">「カントン語音れん」の使い方を見る</a>
        </div>
      </section>
    </SubpageFrame>
  )
}
