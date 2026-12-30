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
  title: '広東語辞書の更新情報',
  description: 'スラング式カントン語音れんの更新情報です。広東語辞書、発音、学習機能の変更点を日付ごとに掲載します。',
  path: '/updates',
});

export default function UpdatesPage() {
  const updates = [
    {
      date: '2026/11/16',
      title: 'デザインを一新しました',
      content: '香港ネオンをテーマにした赤×翡翠の新しいデザインになりました。ボタンが大きく押しやすく、ハンバーガーメニューやダーク／ライト切り替えを追加し、繁体字フォントも見やすくしました。',
      isNew: true,
    },
    {
      date: '2025/11/01',
      title: '大型アップデート: Vercel に移行',
      content: '広東語万能辞書をVercelプラットフォームに移行し、パフォーマンスと安定性を向上させました。'
    },
    {
      date: '2024/11/01',
      title: 'GAS での「広東語万能辞書」として提供',
      content: 'Google Apps Script上で「広東語万能辞書」としてサービスを開始しました。'
    }
  ];

  return (
    <SubpageFrame path="/updates">
      <h1>更新情報</h1>
      {updates.map((update) => (
        <div className="update-card" key={update.date}>
          <div className="update-date">{update.date}</div>
          <h2>
            {update.title}
            {update.isNew ? <span className="new-badge">NEW</span> : null}
          </h2>
          <p>{update.content}</p>
        </div>
      ))}
    </SubpageFrame>
  );
}


