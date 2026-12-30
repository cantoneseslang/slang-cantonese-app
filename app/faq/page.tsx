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

'use client';

import { useState } from 'react';
import SubpageFrame from '@/components/SubpageFrame';
import { faqs } from '@/lib/faq';

export default function FAQPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <SubpageFrame path="/faq">
      <h1>よくある質問</h1>
      {faqs.map((faq, index) => {
        const open = openIndex === index;
        return (
          <div className={open ? 'faq-item open' : 'faq-item'} key={faq.question}>
            <button
              type="button"
              className="faq-q"
              aria-expanded={open}
              onClick={() => setOpenIndex(open ? null : index)}
            >
              <span className="q-text">{faq.question}</span>
              <span className="faq-icon" aria-hidden="true">{open ? '−' : '+'}</span>
            </button>
            <div className="faq-a" hidden={!open}>
              <p>{faq.answer}</p>
            </div>
          </div>
        );
      })}
    </SubpageFrame>
  );
}
