'use client';

import TeacherMailBox from '@/components/settings/TeacherMailBox';

const sample = [
  { id: '1', body: 'テストだよーん', direction: 'user' as const, created_at: '' },
  { id: '2', body: 'テスト2日目', direction: 'user' as const, created_at: '' },
  { id: '3', body: 'テスト', direction: 'user' as const, created_at: '' },
];

export default function DevMailPreviewPage() {
  return (
    <div style={{ minHeight: '100vh', background: '#e5e7eb', display: 'flex', alignItems: 'flex-end', padding: 24 }}>
      <div style={{ width: 360, background: '#fff', borderRadius: 16, boxShadow: '0 12px 40px rgba(0,0,0,0.18)', padding: '12px 14px' }}>
        <TeacherMailBox user={{ id: 'preview' }} previewMessages={sample} />
      </div>
    </div>
  );
}
