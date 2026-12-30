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

import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: '広東語辞書のサポート',
  description: 'スラング式カントン語音れんのサポート案内です。広東語辞書の使い方や不具合の連絡先を確認できます。',
  path: '/support',
});

export default function SupportPage() {
  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>サポート</h1>
      <p>サポートページです。</p>
    </div>
  );
}


