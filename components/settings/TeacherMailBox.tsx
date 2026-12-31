'use client';

import { useEffect, useRef, useState } from 'react';

type MailUser = { id?: string; email?: string; user_metadata?: { username?: string } } | null;
type MailKind = '不具合報告' | '希望要望';
type MailItem = { id: string; body: string; direction: 'user' | 'staff'; created_at: string };

export default function TeacherMailBox({ user, previewMessages }: { user: MailUser; previewMessages?: MailItem[] }) {
  const [draft, setDraft] = useState('');
  const [kind, setKind] = useState<MailKind | ''>('');
  const [photoName, setPhotoName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [messages, setMessages] = useState<MailItem[]>(previewMessages || []);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [notice, setNotice] = useState('');
  const [noticeOk, setNoticeOk] = useState(false);
  const noticeRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (previewMessages || !user?.id) return;
    let active = true;
    fetch('/api/support-messages')
      .then((response) => response.json())
      .then((data) => {
        if (active && data.success) setMessages(data.messages || []);
      })
      .catch(() => {
        if (active) setNotice('これまでの連絡を読み込めませんでした');
      });
    return () => {
      active = false;
    };
  }, [user?.id, previewMessages]);

  const send = async () => {
    const message = draft.trim();
    if (!message || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setNotice('');
    try {
      let photo: { name: string; type: string; data: string } | undefined;
      if (photoFile) {
        if (photoFile.size > 4 * 1024 * 1024) {
          setNoticeOk(false);
          setNotice('写真は4MB以下にしてください');
          return;
        }
        photo = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve({ name: photoFile.name, type: photoFile.type, data: String(reader.result || '') });
          reader.onerror = () => reject(new Error('read'));
          reader.readAsDataURL(photoFile);
        });
      }
      const response = await fetch('/api/support-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, kind, photo }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setNoticeOk(false);
        setNotice(data.error || '送信できませんでした');
        return;
      }
      if (data.message) setMessages((current) => [...current, data.message]);
      setDraft('');
      setKind('');
      setPhotoFile(null);
      setPhotoName('');
      setPhotoUrl('');
      if (fileRef.current) fileRef.current.value = '';
      setNoticeOk(data.mailed !== false);
      setNotice(data.mailed === false ? (data.error || '画面には残りましたが、メールは届いていません') : '送信しました。');
    } catch {
      setNoticeOk(false);
      setNotice('送信できませんでした');
    } finally {
      sendingRef.current = false;
      setSending(false);
      requestAnimationFrame(() => noticeRef.current?.scrollIntoView({ block: 'nearest' }));
    }
  };

  return (
    <div
      style={{ margin: '8px 0 4px' }}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6b7280', marginBottom: 8 }}>
        スラング先生にメールする
      </label>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        {(['不具合報告', '希望要望'] as MailKind[]).map((label) => {
          const selected = kind === label;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setKind(selected ? '' : label)}
              style={{
                flex: 1,
                height: 36,
                borderRadius: 8,
                border: selected ? '1px solid #2563eb' : '1px solid #d1d5db',
                background: selected ? '#2563eb' : '#fff',
                color: selected ? '#fff' : '#374151',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          style={{
            height: 36,
            padding: '0 12px',
            borderRadius: 8,
            border: '1px solid #d1d5db',
            background: '#fff',
            color: '#374151',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          写真
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setPhotoFile(file);
            setPhotoName(file.name);
            setPhotoUrl(URL.createObjectURL(file));
          }}
        />
        {photoUrl ? (
          <img src={photoUrl} alt="" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 6, border: '1px solid #e5e7eb' }} />
        ) : (
          <span style={{ fontSize: 12, color: '#9ca3af' }}>{photoName || '写真ファイルを添付'}</span>
        )}
      </div>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={2000}
        rows={3}
        placeholder="スラング先生へのメッセージ"
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 10px',
          border: '1px solid #d1d5db',
          borderRadius: 8,
          fontSize: '16px',
          lineHeight: 1.5,
          resize: 'vertical',
          fontFamily: 'inherit',
        }}
      />
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void send();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          disabled={sending || draft.trim().length === 0}
          style={{
            flex: 1,
            height: 36,
            backgroundColor: sending || draft.trim().length === 0 ? '#93c5fd' : '#2563eb',
            color: 'white',
            border: 'none',
            borderRadius: 8,
            fontSize: 14,
            fontWeight: 700,
            cursor: sending || draft.trim().length === 0 ? 'default' : 'pointer',
          }}
        >
          {sending ? '送信中...' : '送信'}
        </button>
        <button
          type="button"
          onClick={() => setShowLog((open) => !open)}
          style={{
            width: 72,
            height: 36,
            borderRadius: 8,
            border: '1px solid #d1d5db',
            background: showLog ? '#111827' : '#fff',
            color: showLog ? '#fff' : '#374151',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ログ
        </button>
      </div>
      {showLog && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, maxHeight: 180, overflowY: 'auto' }}>
          {messages.length === 0 ? (
            <div style={{ fontSize: 13, color: '#6b7280' }}>まだ連絡はありません</div>
          ) : messages.map((item) => (
            <div
              key={item.id}
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                backgroundColor: item.direction === 'staff' ? '#eff6ff' : '#f9fafb',
                border: `1px solid ${item.direction === 'staff' ? '#bfdbfe' : '#e5e7eb'}`,
                color: '#1f2937',
                fontSize: 13,
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: item.direction === 'staff' ? '#1d4ed8' : '#6b7280', marginBottom: 2 }}>
                {item.direction === 'staff' ? 'スラング先生' : 'あなた'}
              </div>
              {item.body}
            </div>
          ))}
        </div>
      )}
      {notice && (
        <div
          ref={noticeRef}
          style={{
            marginTop: 8,
            padding: '10px 12px',
            borderRadius: 8,
            backgroundColor: noticeOk ? '#dcfce7' : '#fee2e2',
            border: `1px solid ${noticeOk ? '#86efac' : '#fecaca'}`,
            color: noticeOk ? '#166534' : '#991b1b',
            fontSize: 14,
            fontWeight: 700,
            lineHeight: 1.5,
          }}
        >
          {notice}
        </div>
      )}
    </div>
  );
}
