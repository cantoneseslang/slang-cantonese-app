/**
 * ⚠️ 重要：このファイルは法的文書（特定商取引法に基づく表示）を含みます
 * 
 * このファイルは変更履歴が法的に重要です。
 * マージや自動修正時には注意が必要です。
 * 
 * 変更する場合は必ず以下を確認してください：
 * - 法的文書の内容が正しく更新されているか
 * - 過去のコミット履歴で意図しない変更が入っていないか
 * - すべての項目が完全に含まれているか
 * 
 * このファイルを簡易版に戻したり、内容を削除しないでください。
 * 
 * 注意：このファイルは利用規約ページのタブに統合されています。
 * 詳細な内容は app/legal/terms/page.tsx の tokushoContent を参照してください。
 */

import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: '特定商取引法に基づく表示',
  description: 'スラング式カントン語音れんの特定商取引法に基づく表示です。広東語辞書サービスの販売条件を掲載します。',
  path: '/legal/tokusho',
});

export default function TokushoPage() {
  return (
    <main style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1.5rem' }}>
      <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.75rem' }}>特定商取引法に基づく表示</h1>
      <ul style={{ paddingLeft: '1.25rem', color: '#374151', display: 'grid', gap: 8 }}>
        <li>事業者名：LIFESUPPORT(HK)LIMITED</li>
        <li>所在地：Hong Kong</li>
        <li>お問い合わせ：info@lifesupporthk.com</li>
        <li>販売価格・支払方法：各プランの案内ページに記載</li>
        <li>役務の提供時期：決済完了後ただちに利用可能</li>
        <li>返品・キャンセル：デジタルサービスの性質上、原則不可</li>
      </ul>
      <p style={{ marginTop: '1rem', color: '#3b82f6', fontSize: '0.875rem' }}>
        <a href="/legal/terms" style={{ textDecoration: 'underline' }}>
          詳細な特商法表記はこちら（利用規約ページの特商法表記タブ）
        </a>
      </p>
    </main>
  );
}
