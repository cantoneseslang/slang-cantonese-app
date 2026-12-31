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

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus('idle');

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        setSubmitStatus('success');
        setFormData({ name: '', email: '', message: '' });
      } else {
        const data = await response.json();
        throw new Error(data.error || '送信に失敗しました');
      }
    } catch (error: any) {
      console.error('Contact form error:', error);
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SubpageFrame path="/contact">
      <h1>お問い合わせ</h1>
      <p className="sub-lead">お問い合わせは以下のフォームから送信してください。</p>
      <div className="info-panel">
        <div className="ip-row"><span className="ip-label">EMAIL</span><a href="mailto:info@lifesupporthk.com">info@lifesupporthk.com</a></div>
        <div className="ip-row"><span className="ip-label">HOURS</span><span>平日 10:00-18:00 (JST)</span></div>
      </div>

      {submitStatus === 'success' && (
        <div className="c-banner ok">
          お問い合わせを受け付けました。ありがとうございます。
        </div>
      )}

      {submitStatus === 'error' && (
        <div className="c-banner ng">
          送信に失敗しました。しばらくしてから再度お試しください。
        </div>
      )}

      <form className="c-form" onSubmit={handleSubmit}>
        <div className="c-field">
          <label htmlFor="name">お名前</label>
          <input
            className="c-input"
            type="text"
            id="name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            autoComplete="name"
          />
        </div>

        <div className="c-field">
          <label htmlFor="email">メールアドレス</label>
          <input
            className="c-input"
            type="email"
            id="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            required
            autoComplete="email"
          />
        </div>

        <div className="c-field">
          <label htmlFor="message">メッセージ</label>
          <textarea
            className="c-area"
            id="message"
            value={formData.message}
            onChange={(e) => setFormData({ ...formData, message: e.target.value })}
            required
            rows={8}
          />
        </div>

        <button className="c-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? '送信中...' : '送信'}
        </button>
      </form>
    </SubpageFrame>
  );
}


