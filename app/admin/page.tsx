/**
 * ⚠️ 重要：このファイルは管理者ページの全機能を含みます
 * 
 * このファイルは意図しない変更を防ぐため保護されています。
 * マージや自動修正時には注意が必要です。
 * 
 * このファイルには以下の重要な機能が含まれています：
 * - ユーザー管理機能
 * - ボタン利用分析機能
 * - お気に入りデータ分析機能
 * - 管理者認証機能
 * 
 * 変更する場合は必ず以下を確認してください：
 * - 変更内容が正しいか
 * - 既存の機能が壊れていないか
 * - 過去のコミット履歴で意図しない変更が入っていないか
 * 
 * このファイルを簡易版に戻したり、主要機能を削除しないでください。
 */

'use client';

import { useState, useEffect, useMemo, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ComposedChart, Line, Bar, BarChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList } from 'recharts';

// 管理者ページは認証が必要なため、動的ページとして扱う
export const dynamic = 'force-dynamic';

interface User {
  id: string;
  email: string;
  username: string | null;
  membership_type: string | null;
  subscription_expires_at: string | null;
  has_password: boolean;
  last_sign_in_at: string | null;
  created_at: string;
  updated_at: string | null;
  survey_gender: string | null;
  survey_residence: string | null;
  survey_residence_other: string | null;
  survey_cantonese_level: string | null;
  survey_completed: boolean;
}

type ButtonAnalyticsRow = {
  user_id: string;
  email: string;
  pressed: number;
  not_pressed: number;
  favorites_count: number;
  favorite_words: string[];
  bookmark_count: number;
  convert_cantonese_count: number;
  convert_japanese_count: number;
  convert_char_count: number;
  interpreter_cantonese_count: number;
  interpreter_mandarin_count: number;
  interpreter_total_count: number;
};

type ButtonSortKey = 'email' | 'pressed' | 'not_pressed' | 'favorites_count' | 'bookmark_count' | 'convert_cantonese_count' | 'convert_japanese_count' | 'convert_char_count' | 'interpreter_cantonese_count' | 'interpreter_mandarin_count' | 'interpreter_total_count' | 'favorite_words';

const defaultButtonSort: { key: ButtonSortKey | null; dir: 'desc' | 'asc' } = { key: 'pressed', dir: 'desc' };
const LIST_PAGE_SIZE = 30;

type MemberSortKey = 'id' | 'email' | 'username' | 'membership_type' | 'subscription_expires_at' | 'favorites' | 'has_password' | 'last_sign_in_at' | 'created_at' | 'survey_gender' | 'survey_residence' | 'survey_cantonese_level';
const defaultMemberSort: { key: MemberSortKey | null; dir: 'desc' | 'asc' } = { key: 'created_at', dir: 'desc' };
const memberDateKeys = new Set<MemberSortKey>(['subscription_expires_at', 'last_sign_in_at', 'created_at']);
const membershipRank: Record<string, number> = { lifetime: 3, subscription: 2, free: 1 };
const levelRank: Record<string, number> = { 上級者: 3, 中級者: 2, 初心者: 1 };
const monthColors = ['#2563eb', '#0ea5e9', '#14b8a6', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#6366f1', '#64748b'];

function memberSortValue(row: User, key: MemberSortKey, favorites: Record<string, number>): string | number | null {
  switch (key) {
    case 'id': return row.id;
    case 'email': return row.email || '';
    case 'username': return row.username || '';
    case 'membership_type': return membershipRank[row.membership_type || 'free'] ?? 0;
    case 'subscription_expires_at': return row.subscription_expires_at ? new Date(row.subscription_expires_at).getTime() : null;
    case 'favorites': return favorites[row.id] ?? 0;
    case 'has_password': return row.has_password ? 1 : 0;
    case 'last_sign_in_at': return row.last_sign_in_at ? new Date(row.last_sign_in_at).getTime() : null;
    case 'created_at': return new Date(row.created_at).getTime();
    case 'survey_gender': return row.survey_gender || '';
    case 'survey_residence': return row.survey_residence === '海外' ? `海外 ${row.survey_residence_other || ''}` : (row.survey_residence || '');
    case 'survey_cantonese_level': return levelRank[row.survey_cantonese_level || ''] ?? 0;
  }
}

function compareAdminValues(left: string | number | null, right: string | number | null, dir: 'desc' | 'asc') {
  if (left == null && right == null) return 0;
  if (left == null) return 1;
  if (right == null) return -1;
  const factor = dir === 'desc' ? -1 : 1;
  if (typeof left === 'string' || typeof right === 'string') {
    return String(left).localeCompare(String(right), 'ja') * factor;
  }
  return (left - right) * factor;
}

function countNamed(users: User[], pick: (user: User) => string, order: Array<{ name: string; color: string }>) {
  const counts = new Map(order.map((item) => [item.name, 0]));
  for (const user of users) {
    const name = pick(user);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return order
    .map((item) => ({ ...item, value: counts.get(item.name) ?? 0 }))
    .filter((item) => item.value > 0);
}

function buttonSortValue(row: ButtonAnalyticsRow, key: ButtonSortKey): string | number {
  if (key === 'email') return row.email || '';
  if (key === 'favorite_words') return row.favorite_words?.length ?? 0;
  return row[key] || 0;
}

const GENDER_ORDER = [
  { name: '男性', color: '#2563eb' },
  { name: '女性', color: '#ec4899' },
  { name: '答えたくない', color: '#a855f7' },
  { name: '未回答', color: '#d1d5db' },
];

const LEVEL_ORDER = [
  { name: '初心者', color: '#22c55e' },
  { name: '中級者', color: '#2563eb' },
  { name: '上級者', color: '#a855f7' },
  { name: '未回答', color: '#d1d5db' },
];

const MEMBERSHIP_ORDER = [
  { name: 'ブロンズ会員', color: '#b45309' },
  { name: 'シルバー会員', color: '#64748b' },
  { name: 'ゴールド会員', color: '#eab308' },
];

function ShareBars({
  title,
  data,
  order,
  sort = 'given',
}: {
  title: string;
  data: Array<{ name: string; value: number; color: string }>;
  order?: Array<{ name: string; color: string }>;
  sort?: 'count' | 'given';
}) {
  const base = (order ?? data).map((item) => {
    const found = data.find((row) => row.name === item.name);
    return { name: item.name, color: item.color, value: found?.value ?? 0 };
  });
  const rows = sort === 'count' ? [...base].sort((a, b) => b.value - a.value) : base;
  const total = rows.reduce((sum, item) => sum + item.value, 0);
  const max = rows.reduce((peak, item) => Math.max(peak, item.value), 0);
  return (
    <div className="adm-card">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <div className="adm-empty">データがありません</div>
      ) : (
        <ul className="break-list">
          {rows.map((item) => {
            const width = max > 0 && item.value > 0 ? (item.value / max) * 100 : 0;
            const pctLabel = item.value === 0 || total === 0 ? '0' : ((item.value / total) * 100).toFixed(1);
            return (
              <li className="break-row" key={item.name}>
                <span className="break-chip" style={{ background: item.color }} />
                <span className="break-name">{item.name}</span>
                <span className="break-track">
                  {item.value > 0 && (
                    <span
                      className="break-fill"
                      style={{ width: `${width}%`, background: item.color, minWidth: width > 0 && width < 3 ? 6 : undefined }}
                    />
                  )}
                </span>
                <span className="break-val">{item.value}人（{pctLabel}%）</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ExpandListButton({ shown, total, onExpand, onCollapse }: { shown: number; total: number; onExpand: () => void; onCollapse: () => void }) {
  if (total <= LIST_PAGE_SIZE) return null;
  const remaining = total - shown;
  return (
    <div style={{ marginTop: '0.75rem' }}>
      {remaining > 0 && (
        <button
          type="button"
          onClick={onExpand}
          style={{ padding: '0.45rem 0.9rem', minHeight: 44, backgroundColor: '#e63b2f', color: '#fff', border: 'none', borderRadius: '999px', cursor: 'pointer', fontWeight: 900 }}
        >
          {`さらに${Math.min(LIST_PAGE_SIZE, remaining)}人表示（残り${remaining}人）`}
        </button>
      )}
      {shown > LIST_PAGE_SIZE && (
        <button
          type="button"
          onClick={onCollapse}
          style={{ marginLeft: remaining > 0 ? '0.5rem' : 0, padding: '0.45rem 0.9rem', minHeight: 44, backgroundColor: 'transparent', color: 'var(--adm-ink)', border: '1.5px solid var(--adm-line)', borderRadius: '999px', cursor: 'pointer', fontWeight: 700 }}
        >
          30人に戻す
        </button>
      )}
    </div>
  );
}

function lookupOneLine(text: string) {
  return String(text || '').split(/\n+/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ／ ');
}

export default function AdminPage() {
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [favoritesCountMap, setFavoritesCountMap] = useState<Record<string, number>>({});
  const [buttonAnalytics, setButtonAnalytics] = useState<ButtonAnalyticsRow[]>([]);
  const [buttonSort, setButtonSort] = useState(defaultButtonSort);
  const [buttonDaily, setButtonDaily] = useState<Array<{ day: string; count: number; cumulative: number }>>([]);
  const [topButtons, setTopButtons] = useState<Array<{ label: string; count: number }>>([]);
  const [topFavoriteWords, setTopFavoriteWords] = useState<Array<{ word: string; count: number }>>([]);
  const [buttonListLimit, setButtonListLimit] = useState(LIST_PAGE_SIZE);
  const [memberListLimit, setMemberListLimit] = useState(LIST_PAGE_SIZE);
  const [memberSort, setMemberSort] = useState(defaultMemberSort);
  const [buttonTotal, setButtonTotal] = useState<number>(0);
  const [buttonLoading, setButtonLoading] = useState(false);
  const [buttonError, setButtonError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ username: string; membership_type: string }>({ username: '', membership_type: 'free' });
  const [analyticsData, setAnalyticsData] = useState<Array<{ month: string; registrations: number; revenueJPY: number; revenueHKD: number }>>([]);
  const [salesCurrency, setSalesCurrency] = useState<'JPY' | 'HKD'>('JPY');
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [supportMessages, setSupportMessages] = useState<Array<{ id: string; user_id: string; username: string | null; email: string | null; body: string; direction: 'user' | 'staff'; created_at: string }>>([]);
  const [supportReplies, setSupportReplies] = useState<Record<string, string>>({});
  const [supportSending, setSupportSending] = useState<string | null>(null);
  const [lookupEvents, setLookupEvents] = useState<Array<{ id: string; created_at: string; route: string; direction: string; input: string; output: string }>>([]);
  const [lookupCounts, setLookupCounts] = useState<Array<{ input: string; count: number }>>([]);
  const [lookupReviews, setLookupReviews] = useState<Array<{ id: string; phrase: string; kind: string; status: string }>>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [confirmReadings, setConfirmReadings] = useState('');
  const [confirmJapanese, setConfirmJapanese] = useState('');
  const [confirmReviewId, setConfirmReviewId] = useState('');
  const [pronAnalytics, setPronAnalytics] = useState<{
    tableMissing: boolean;
    summary: { totalChecks: number; todayChecks: number; totalTests: number; avgTestScore: number | null; activeUsers: number; passRate: number | null };
    daily: Array<{ day: string; checks: number; tests: number; cumulative: number }>;
    users: Array<{
      user_id: string;
      email: string;
      membership_type: string;
      checks_total: number;
      checks_today: number;
      cantonese_1_count: number;
      cantonese_2_count: number;
      mandarin_count: number;
      pass_rate: number | null;
      tests_completed: number;
      avg_score: number | null;
      best_score: number | null;
      avg_duration_ms: number | null;
      last_used_at: string | null;
    }>;
  }>({
    tableMissing: false,
    summary: { totalChecks: 0, todayChecks: 0, totalTests: 0, avgTestScore: null, activeUsers: 0, passRate: null },
    daily: [],
    users: [],
  });
  const [pronLoading, setPronLoading] = useState(false);
  const [pronError, setPronError] = useState<string | null>(null);
  const [pronListLimit, setPronListLimit] = useState(LIST_PAGE_SIZE);
  const [securityStats, setSecurityStats] = useState<{
    tableMissing: boolean;
    posture: {
      turnstileConfigured: boolean;
      stripeWebhookProtected: boolean;
      cancelOwnershipProtected: boolean;
      pronunciationLoginRequired: boolean;
      cronSecretConfigured: boolean;
    };
    summary: {
      last24hTotal: number;
      last7dTotal: number;
      loginFailed24h: number;
      turnstileFailed24h: number;
      unauthorizedAdmin24h: number;
      unauthorizedApi24h: number;
      quotaLimitHit24h: number;
    };
    topIps: Array<{ ip_address: string; count: number; critical_count: number; last_seen: string; types: string[] }>;
    recentEvents: Array<{
      id: string;
      event_type: string;
      severity: 'info' | 'warn' | 'critical';
      identifier: string | null;
      ip_address: string;
      path: string;
      detail: Record<string, unknown>;
      created_at: string;
    }>;
  }>({
    tableMissing: false,
    posture: {
      turnstileConfigured: false,
      stripeWebhookProtected: true,
      cancelOwnershipProtected: true,
      pronunciationLoginRequired: true,
      cronSecretConfigured: true,
    },
    summary: {
      last24hTotal: 0,
      last7dTotal: 0,
      loginFailed24h: 0,
      turnstileFailed24h: 0,
      unauthorizedAdmin24h: 0,
      unauthorizedApi24h: 0,
      quotaLimitHit24h: 0,
    },
    topIps: [],
    recentEvents: [],
  });
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);

  useEffect(() => {
    checkAdminAccess();
  }, []);

  const checkAdminAccess = async () => {
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      
      if (!currentUser) {
        // ログインページにリダイレクトし、管理者用であることを示す
        router.push('/login?redirect=/admin&message=管理者ページにアクセスするにはログインが必要です');
        return;
      }

      setUser(currentUser);
      
      // 管理者チェック（emailが特定のドメイン、またはuser_metadataにis_adminフラグがある場合）
      const adminEmails = ['bestinksalesman@gmail.com']; // 管理者のメールアドレスを設定
      const isUserAdmin = 
        adminEmails.includes(currentUser.email || '') ||
        currentUser.user_metadata?.is_admin === true;
      
      if (!isUserAdmin) {
        alert('このページにアクセスする権限がありません');
        router.push('/');
        return;
      }

      setIsAdmin(true);
      fetchUsers();
      fetchFavoritesCount();
      fetchButtonAnalytics();
      fetchAnalytics();
      fetchSupportMessages();
      fetchLookups();
      fetchPronAnalytics();
      fetchSecurityEvents();
    } catch (error) {
      console.error('管理者チェックエラー:', error);
      router.push('/login');
    }
  };

  const fetchPronAnalytics = async () => {
    try {
      setPronLoading(true);
      setPronError(null);
      const res = await fetch('/api/admin/pronunciation-analytics');
      const data = await res.json();
      if (data.success) {
        setPronAnalytics({
          tableMissing: Boolean(data.tableMissing),
          summary: data.summary,
          daily: data.daily || [],
          users: data.users || [],
        });
      } else {
        setPronError(data.error || '発音統計を取得できませんでした');
      }
    } catch {
      setPronError('発音統計を取得できませんでした');
    } finally {
      setPronLoading(false);
    }
  };

  const fetchSecurityEvents = async () => {
    try {
      setSecurityLoading(true);
      setSecurityError(null);
      const res = await fetch('/api/admin/security-events');
      const data = await res.json();
      if (data.success) {
        setSecurityStats({
          tableMissing: Boolean(data.tableMissing),
          posture: data.posture,
          summary: data.summary,
          topIps: data.topIps || [],
          recentEvents: data.recentEvents || [],
        });
      } else {
        setSecurityError(data.error || 'セキュリティログを取得できませんでした');
      }
    } catch {
      setSecurityError('セキュリティログを取得できませんでした');
    } finally {
      setSecurityLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const response = await fetch('/api/admin/lookups');
      const data = await response.json();
      if (!data.success) {
        setLookupError(data.error || '検索ログを読めませんでした');
        return;
      }
      setLookupError(null);
      setLookupEvents(data.events || []);
      setLookupCounts(data.counts || []);
      setLookupReviews(data.reviews || []);
    } catch (error) {
      console.error('検索ログ取得エラー', error);
      setLookupError('検索ログを読めませんでした');
    }
  };

  const postLookup = async (body: Record<string, unknown>) => {
    const response = await fetch('/api/admin/lookups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!data.success) {
      setLookupError(data.error || '保存できませんでした');
      return;
    }
    setConfirmPhrase('');
    setConfirmReadings('');
    setConfirmJapanese('');
    setConfirmReviewId('');
    fetchLookups();
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/admin/users');
      const data = await response.json();
      
      console.log('📊 APIレスポンス:', {
        success: data.success,
        usersCount: data.users?.length || 0,
        sampleUsers: data.users?.slice(0, 3),
        allUsers: data.users
      });
      
      if (data.success) {
        const fetchedUsers = data.users || [];
        
        // デバッグ: 会員種別の集計
        const lifetimeCount = fetchedUsers.filter((u: User) => u.membership_type === 'lifetime').length;
        const subscriptionCount = fetchedUsers.filter((u: User) => u.membership_type === 'subscription').length;
        const freeCount = fetchedUsers.filter((u: User) => u.membership_type === 'free' || !u.membership_type).length;
        
        console.log('📊 フロントエンドでの会員種別集計:', {
          lifetime: lifetimeCount,
          subscription: subscriptionCount,
          free: freeCount,
          total: fetchedUsers.length,
          lifetimeUsers: fetchedUsers.filter((u: User) => u.membership_type === 'lifetime').map((u: User) => ({
            id: u.id,
            email: u.email,
            membership_type: u.membership_type
          }))
        });
        
        setUsers(fetchedUsers);
      } else {
        console.error('ユーザー取得エラー:', data);
        // 詳細なエラー情報を表示
        const errorMsg = data.error || '不明なエラー';
        const details = data.details ? `\n詳細: ${data.details}` : '';
        alert(`❌ ユーザー情報の取得に失敗しました\n\n${errorMsg}${details}`);
        setUsers([]);
      }
    } catch (error: any) {
      console.error('ユーザー取得エラー:', error);
      alert(`❌ ユーザー情報の取得に失敗しました\n\n${error.message || String(error)}`);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchFavoritesCount = async () => {
    try {
      const res = await fetch('/api/admin/favorites');
      const data = await res.json();
      if (data.success) {
        const map: Record<string, number> = {};
        (data.favorites || []).forEach((u: any) => {
          map[u.user_id] = u.favorites_count || 0;
        });
        setFavoritesCountMap(map);
      }
    } catch (e) {
      console.error('お気に入り数取得エラー', e);
    }
  }

  const fetchButtonAnalytics = async () => {
    try {
      setButtonLoading(true);
      setButtonError(null);
      const res = await fetch('/api/admin/button-analytics');
      const data = await res.json();
      if (data.success) {
        setButtonTotal(data.total_buttons || 0);
        setButtonAnalytics(data.users || []);
        setButtonDaily(data.daily || []);
        setTopButtons(data.top_buttons || []);
        setTopFavoriteWords(data.top_favorite_words || []);
      } else {
        setButtonError(data.error || '集計に失敗しました');
      }
    } catch (e) {
      console.error('ボタン集計取得エラー', e);
      setButtonError('集計に失敗しました');
    } finally {
      setButtonLoading(false);
    }
  }

  const fetchSupportMessages = async () => {
    try {
      const response = await fetch('/api/admin/support-messages');
      const data = await response.json();
      if (data.success) setSupportMessages(data.messages || []);
    } catch (error) {
      console.error('連絡取得エラー', error);
    }
  };

  const sendSupportReply = async (userId: string) => {
    const message = (supportReplies[userId] || '').trim();
    if (!message || supportSending) return;
    setSupportSending(userId);
    try {
      const response = await fetch('/api/admin/support-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, message }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        alert(data.error || '返信できませんでした');
        return;
      }
      setSupportReplies((current) => ({ ...current, [userId]: '' }));
      await fetchSupportMessages();
      if (data.mailed === false) alert(data.error || 'メール送信に失敗しました');
    } catch {
      alert('返信できませんでした');
    } finally {
      setSupportSending(null);
    }
  };

  const fetchAnalytics = async () => {
    try {
      setAnalyticsLoading(true);
      const response = await fetch('/api/admin/analytics');
      const data = await response.json();
      
      if (data.success) {
        setAnalyticsData(data.data || []);
      } else {
        console.error('分析データ取得エラー:', data);
      }
    } catch (error) {
      console.error('分析データ取得エラー:', error);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleEdit = (user: User) => {
    setEditingUser(user.id);
    setEditForm({
      username: user.username || '',
      membership_type: user.membership_type || 'free'
    });
  };

  const handleCancelEdit = () => {
    setEditingUser(null);
    setEditForm({ username: '', membership_type: 'free' });
  };

  const handleSaveEdit = async (userId: string) => {
    try {
      const response = await fetch('/api/admin/update-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: userId,
          username: editForm.username.trim(),
          membership_type: editForm.membership_type
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        alert('ユーザー情報を更新しました');
        setEditingUser(null);
        fetchUsers(); // 一覧を再取得
        fetchFavoritesCount(); // お気に入り数も再取得
      } else {
        alert('更新に失敗しました: ' + data.error);
      }
    } catch (error: any) {
      console.error('更新エラー:', error);
      alert('更新に失敗しました');
    }
  };

  const getMembershipLabel = (type: string | null) => {
    switch (type) {
      case 'free': return 'ブロンズ会員';
      case 'subscription': return 'シルバー会員';
      case 'lifetime': return 'ゴールド会員';
      default: return '未設定';
    }
  };

  const formatCompactDateTime = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const cycleButtonSort = (key: ButtonSortKey) => {
    setButtonSort((current) => {
      if (current.key !== key) return { key, dir: 'desc' };
      if (current.dir === 'desc') return { key, dir: 'asc' };
      return { key: null, dir: 'desc' };
    });
  };

  const sortedButtonAnalytics = useMemo(() => {
    if (!buttonSort.key) return buttonAnalytics;
    const factor = buttonSort.dir === 'desc' ? -1 : 1;
    const key = buttonSort.key;
    return [...buttonAnalytics].sort((a, b) => {
      const left = buttonSortValue(a, key);
      const right = buttonSortValue(b, key);
      if (typeof left === 'string' || typeof right === 'string') {
        return String(left).localeCompare(String(right), 'ja') * factor;
      }
      return (left - right) * factor;
    });
  }, [buttonAnalytics, buttonSort]);

  const cycleMemberSort = (key: MemberSortKey) => {
    setMemberSort((current) => {
      if (current.key !== key) return { key, dir: 'desc' };
      if (current.dir === 'desc') return { key, dir: 'asc' };
      return { key: null, dir: 'desc' };
    });
  };

  const sortedMembers = useMemo(() => {
    if (!memberSort.key) return users;
    const key = memberSort.key;
    return [...users].sort((a, b) => compareAdminValues(
      memberSortValue(a, key, favoritesCountMap),
      memberSortValue(b, key, favoritesCountMap),
      memberSort.dir
    ));
  }, [users, memberSort, favoritesCountMap]);

  const genderShares = useMemo(() => countNamed(users, (user) => user.survey_gender || '未回答', GENDER_ORDER), [users]);

  const levelShares = useMemo(() => countNamed(users, (user) => user.survey_cantonese_level || '未回答', LEVEL_ORDER), [users]);

  const membershipShares = useMemo(() => countNamed(users, (user) => getMembershipLabel(user.membership_type), MEMBERSHIP_ORDER), [users]);

  const registrationShares = useMemo(() => {
    const counts = new Map<string, number>();
    for (const user of users) {
      const date = new Date(user.created_at);
      const month = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}`;
      counts.set(month, (counts.get(month) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, value], index) => ({ name, value, color: monthColors[index % monthColors.length] }));
  }, [users]);

  const memberTh: CSSProperties = {
    padding: '0.6rem 0.75rem',
    textAlign: 'left',
    fontWeight: 600,
    fontSize: '0.875rem',
    color: 'inherit',
    whiteSpace: 'nowrap',
    writingMode: 'horizontal-tb',
    wordBreak: 'keep-all',
    overflowWrap: 'normal',
    lineHeight: 1.25,
  };

  const memberTd: CSSProperties = {
    padding: '0.6rem 0.75rem',
    fontSize: '0.875rem',
    lineHeight: 1.5,
    whiteSpace: 'nowrap',
    writingMode: 'horizontal-tb',
    wordBreak: 'keep-all',
    overflowWrap: 'normal',
    verticalAlign: 'middle',
  };

  if (!isAdmin) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '1.25rem'
      }}>
        認証中...
      </div>
    );
  }

  const totalUsers = users.length;
  const bronzeCount = users.filter(u => u.membership_type === 'free' || !u.membership_type).length;
  const silverCount = users.filter(u => u.membership_type === 'subscription').length;
  const goldCount = users.filter(u => u.membership_type === 'lifetime').length;
  const shareOf = (count: number) => (totalUsers ? ((count / totalUsers) * 100).toFixed(1) : '0.0');
  const peopleShare = (count: number) => (count === 0 ? '0人（0%）' : `${count}人（${shareOf(count)}%）`);
  const salesKey = salesCurrency === 'JPY' ? 'revenueJPY' : 'revenueHKD';

  return (
    <div className="admin-page">
      <div className="admin-sheet">
        <header className="adm-head">
          <span className="adm-stamp" aria-hidden="true">音</span>
          <div>
            <h1>管理者ダッシュボード</h1>
            <p>会員情報管理システム</p>
          </div>
          <div className="adm-head-side">
            <span className="adm-mail">{user?.email}</span>
            <button
              type="button"
              className="adm-logout"
              onClick={() => {
                supabase.auth.signOut();
                router.push('/login');
              }}
            >
              ログアウト
            </button>
          </div>
        </header>

        <section className="adm-sec">
          <h2>統計情報</h2>
          <div className="adm-stats">
            <div className="adm-stat">
              <p>総ユーザー数</p>
              <strong>{totalUsers}</strong>
              <span>{peopleShare(totalUsers)}</span>
            </div>
            <div className="adm-stat">
              <p>ブロンズ会員</p>
              <strong>{bronzeCount}</strong>
              <span>{peopleShare(bronzeCount)}</span>
            </div>
            <div className="adm-stat">
              <p>シルバー会員</p>
              <strong>{silverCount}</strong>
              <span>{peopleShare(silverCount)}</span>
            </div>
            <div className="adm-stat">
              <p>ゴールド会員</p>
              <strong>{goldCount}</strong>
              <span>{peopleShare(goldCount)}</span>
            </div>
          </div>
          <div className="adm-tier-stack">
            <div className="adm-tier-bar" role="img" aria-label={`構成比：ブロンズ${shareOf(bronzeCount)}%、シルバー${shareOf(silverCount)}%、ゴールド${shareOf(goldCount)}%`}>
              <i style={{ width: `${shareOf(bronzeCount)}%`, background: '#b45309', minWidth: bronzeCount > 0 ? 2 : 0 }} />
              <i style={{ width: `${shareOf(silverCount)}%`, background: '#64748b', minWidth: silverCount > 0 ? 2 : 0 }} />
              <i style={{ width: `${shareOf(goldCount)}%`, background: '#eab308', minWidth: goldCount > 0 ? 2 : 0 }} />
            </div>
            <p>ブロンズ {bronzeCount}人（{shareOf(bronzeCount)}%）　シルバー {silverCount}人（{shareOf(silverCount)}%）　ゴールド {goldCount}人（{shareOf(goldCount)}%）</p>
          </div>
        </section>

        <div className="adm-grid2">
          <section className="adm-card">
            <h3>月別会員登録数</h3>
            {analyticsLoading ? (
              <div className="adm-empty">読み込み中...</div>
            ) : analyticsData.length === 0 ? (
              <div className="adm-empty">データがありません</div>
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <ComposedChart data={analyticsData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(127,127,127,.35)" />
                  <XAxis dataKey="month" tick={{ fontSize: 13, fill: 'currentColor' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: 'currentColor' }} />
                  <Tooltip formatter={(value) => [`${Number(value)}人`, '会員登録数']} />
                  <Bar dataKey="registrations" name="会員登録数" fill="#1db99a" radius={[8, 8, 0, 0]}>
                    <LabelList dataKey="registrations" position="top" fontSize={12} />
                  </Bar>
                  <Line type="monotone" dataKey="registrations" name="会員登録数" stroke="#0f7663" strokeWidth={2} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </section>
          <section className="adm-card">
            <div className="adm-card-head">
              <h3>月別売上</h3>
              <div className="adm-cur" role="group" aria-label="売上の通貨を切り替える">
                <button type="button" aria-pressed={salesCurrency === 'JPY'} onClick={() => setSalesCurrency('JPY')}>JPY</button>
                <button type="button" aria-pressed={salesCurrency === 'HKD'} onClick={() => setSalesCurrency('HKD')}>HKD</button>
              </div>
            </div>
            {analyticsLoading ? (
              <div className="adm-empty">読み込み中...</div>
            ) : analyticsData.length === 0 ? (
              <div className="adm-empty">データがありません</div>
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={analyticsData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(127,127,127,.35)" />
                  <XAxis dataKey="month" tick={{ fontSize: 13, fill: 'currentColor' }} />
                  <YAxis tick={{ fontSize: 13, fill: 'currentColor' }} />
                  <Tooltip formatter={(value) => [salesCurrency === 'JPY' ? `¥${Number(value).toLocaleString()}` : `HK$${Number(value).toLocaleString()}`, '売上']} />
                  <Bar dataKey={salesKey} name={salesCurrency === 'JPY' ? '売上 (JPY)' : '売上 (HKD)'} fill="#e63b2f" radius={[8, 8, 0, 0]}>
                    <LabelList
                      dataKey={salesKey}
                      position="top"
                      fontSize={11}
                      formatter={(value) => {
                        const amount = Number(value);
                        if (!amount) return '0';
                        return salesCurrency === 'JPY' ? `¥${amount.toLocaleString()}` : `HK$${amount.toLocaleString()}`;
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </section>
        </div>

      <section className="adm-sec adm-plain">
        <h2>利用の内訳</h2>
        <div className="break-grid">
          <ShareBars title="男女" data={genderShares} order={GENDER_ORDER} sort="count" />
          <ShareBars title="広東語レベル" data={levelShares} order={LEVEL_ORDER} sort="count" />
          <ShareBars title="会員種別" data={membershipShares} order={MEMBERSHIP_ORDER} sort="given" />
          <ShareBars title="登録月" data={registrationShares} />
        </div>
        <div className="adm-card">
          <h3>毎日のボタン回数と累計</h3>
          {buttonDaily.length === 0 ? (
            <div style={{ color: 'var(--adm-dim)', padding: '1.5rem 0' }}>{buttonLoading ? '読み込み中...' : 'データがありません'}</div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={buttonDaily}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" minTickGap={28} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="count" name="その日の回数" fill="#1db99a" />
                <Line yAxisId="right" dataKey="cumulative" name="累計" stroke="#e63b2f" dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="adm-card">
          <h3>押された回数が多いボタン</h3>
          {topButtons.length === 0 ? (
            <div style={{ color: 'var(--adm-dim)', padding: '1.5rem 0' }}>{buttonLoading ? '読み込み中...' : 'データがありません'}</div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={topButtons} layout="vertical" margin={{ left: 16, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <YAxis type="category" dataKey="label" width={88} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <Tooltip />
                <Bar dataKey="count" name="回数" fill="#1db99a" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="adm-card">
          <h3>お気に入り単語ランキング</h3>
          {topFavoriteWords.length === 0 ? (
            <div style={{ color: 'var(--adm-dim)', padding: '1.5rem 0' }}>{buttonLoading ? '読み込み中...' : 'データがありません'}</div>
          ) : (
            <ResponsiveContainer width="100%" height={560}>
              <BarChart data={[...topFavoriteWords].reverse()} layout="vertical" margin={{ left: 8, right: 24 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <YAxis type="category" dataKey="word" width={220} tick={{ fontSize: 13, fill: 'currentColor' }} />
                <Tooltip />
                <Bar dataKey="count" name="登録数" fill="#1db99a" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className="adm-sec">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1rem'
        }}>
          <h3 style={{
            fontSize: '1.25rem',
            fontWeight: '600',
            marginBottom: 0
          }}>
            🧮 ボタン利用分析
          </h3>
          <button
            onClick={fetchButtonAnalytics}
            disabled={buttonLoading}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: buttonLoading ? '#f0a29b' : '#e63b2f',
              color: 'white',
              border: 'none',
              borderRadius: '999px',
              minHeight: '40px',
              cursor: buttonLoading ? 'wait' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: '600'
            }}
          >
            {buttonLoading ? '集計中...' : '集計更新'}
          </button>
        </div>
        <div style={{ fontSize: '0.875rem', color: 'var(--adm-ink)', marginBottom: '0.75rem' }}>
          総ボタン数: <span style={{ fontWeight: 700 }}>{buttonTotal}</span>
          {buttonError && (
            <span style={{ marginLeft: '0.75rem', color: '#ef4444' }}>{buttonError}</span>
          )}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: 'max-content',
            minWidth: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'auto',
            fontSize: '0.875rem',
            lineHeight: 1.5
          }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                {([
                  ['email', 'Email'],
                  ['pressed', '押した数'],
                  ['not_pressed', '未押数'],
                  ['favorites_count', 'お気に入り数'],
                  ['bookmark_count', 'ブックマーク'],
                  ['convert_cantonese_count', '🇭🇰→🇯🇵'],
                  ['convert_japanese_count', '🇯🇵→🇭🇰'],
                  ['convert_char_count', '翻訳文字数'],
                  ['interpreter_cantonese_count', '通訳（カントン語）'],
                  ['interpreter_mandarin_count', '通訳（中国語）'],
                  ['interpreter_total_count', '通訳（合計）'],
                  ['favorite_words', 'お気に入り単語'],
                ] as Array<[ButtonSortKey, string]>).map(([key, label]) => {
                  const active = buttonSort.key === key;
                  const mark = active ? (buttonSort.dir === 'desc' ? '多い' : '少ない') : '';
                  return (
                    <th key={key} style={memberTh}>
                      <button
                        type="button"
                        onClick={() => cycleButtonSort(key)}
                        title="押すたびに 多い → 少ない → リセット"
                        className={active ? 'sort-on' : undefined}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          margin: 0,
                          font: 'inherit',
                          fontWeight: 600,
                          color: active ? '#e63b2f' : 'inherit',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {label}{mark ? ` ${mark}` : ''}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sortedButtonAnalytics.slice(0, buttonListLimit).map((row, idx) => (
                <tr key={row.user_id} style={{ backgroundColor: idx % 2 === 0 ? 'white' : '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                  <td style={memberTd}>{row.email}</td>
                  <td className="num" style={memberTd}>{row.pressed}</td>
                  <td className="num" style={memberTd}>{row.not_pressed}</td>
                  <td className="num" style={memberTd}>{row.favorites_count || 0}</td>
                  <td className="num" style={memberTd}>{row.bookmark_count || 0}</td>
                  <td className="num" style={memberTd}>{row.convert_cantonese_count || 0}</td>
                  <td className="num" style={memberTd}>{row.convert_japanese_count || 0}</td>
                  <td className="num" style={memberTd}>{(row.convert_char_count || 0).toLocaleString()}</td>
                  <td className="num" style={{ ...memberTd, fontWeight: row.interpreter_cantonese_count > 0 ? 600 : 400 }}>
                    {row.interpreter_cantonese_count || 0}
                  </td>
                  <td className="num" style={{ ...memberTd, fontWeight: row.interpreter_mandarin_count > 0 ? 600 : 400 }}>
                    {row.interpreter_mandarin_count || 0}
                  </td>
                  <td className="num" style={{ ...memberTd, fontWeight: row.interpreter_total_count > 0 ? 700 : 400 }}>
                    {row.interpreter_total_count || 0}
                  </td>
                  <td style={{ ...memberTd, color: '#1f2937', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.favorite_words?.join(', ') || ''}>
                    {row.favorite_words && row.favorite_words.length > 0 
                      ? row.favorite_words.join(', ') 
                      : 'なし'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ExpandListButton
            shown={Math.min(buttonListLimit, sortedButtonAnalytics.length)}
            total={sortedButtonAnalytics.length}
            onExpand={() => setButtonListLimit((current) => current + LIST_PAGE_SIZE)}
            onCollapse={() => setButtonListLimit(LIST_PAGE_SIZE)}
          />
        </div>
      </section>

      <section className="adm-sec">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>🎙 発音チェック頻度・テスト結果</h2>
          <button
            type="button"
            onClick={fetchPronAnalytics}
            disabled={pronLoading}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: pronLoading ? '#f0a29b' : '#e63b2f',
              color: 'white',
              border: 'none',
              borderRadius: '999px',
              minHeight: '40px',
              cursor: pronLoading ? 'wait' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: '600',
            }}
          >
            {pronLoading ? '集計中...' : '集計更新'}
          </button>
        </div>
        {pronError ? <div style={{ color: '#ef4444', marginBottom: '0.75rem' }}>{pronError}</div> : null}
        {pronAnalytics.tableMissing ? (
          <div style={{ padding: '0.9rem 1rem', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #f59e0b', color: '#92400e', fontSize: '0.875rem', marginBottom: '1rem' }}>
            Supabase に <code>pronunciation_usage</code> テーブルがまだ作成されていません。<code>database/migrations/20261231155000_pronunciation_and_security.sql</code> を Supabase SQL Editor で実行してください。
          </div>
        ) : null}
        <div className="adm-stats" style={{ marginBottom: '1.25rem' }}>
          <div className="adm-stat">
            <p>総発音チェック回数</p>
            <strong>{pronAnalytics.summary.totalChecks.toLocaleString()}</strong>
            <span>利用人数 {pronAnalytics.summary.activeUsers}人</span>
          </div>
          <div className="adm-stat">
            <p>本日のチェック（香港時間）</p>
            <strong>{pronAnalytics.summary.todayChecks.toLocaleString()}</strong>
            <span>合格率 {pronAnalytics.summary.passRate != null ? `${pronAnalytics.summary.passRate}%` : '-'}</span>
          </div>
          <div className="adm-stat">
            <p>10項目テスト完了数</p>
            <strong>{pronAnalytics.summary.totalTests.toLocaleString()}</strong>
            <span>有料会員限定</span>
          </div>
          <div className="adm-stat">
            <p>テスト平均点</p>
            <strong>{pronAnalytics.summary.avgTestScore != null ? `${pronAnalytics.summary.avgTestScore}点` : '-'}</strong>
            <span>100点満点</span>
          </div>
        </div>
        {pronAnalytics.daily.length > 0 && (
          <div className="adm-card" style={{ marginBottom: '1rem' }}>
            <h3>直近30日の発音チェック・テスト推移</h3>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={pronAnalytics.daily}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" minTickGap={18} tick={{ fontSize: 12, fill: 'currentColor' }} />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 12, fill: 'currentColor' }} />
                <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 12, fill: 'currentColor' }} />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="checks" name="発音チェック" fill="#1db99a" />
                <Bar yAxisId="left" dataKey="tests" name="10項目テスト" fill="#eab308" />
                <Line yAxisId="right" dataKey="cumulative" name="累計" stroke="#e63b2f" dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                {['Email', '会員種別', '総チェック', '本日', '広東1語', '広東2語', '中国語', '合格率', 'テスト完了', '平均点', '最高点', '平均時間', '最終利用'].map((label) => (
                  <th key={label} style={memberTh}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pronAnalytics.users.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ ...memberTd, textAlign: 'center', color: 'var(--adm-dim)' }}>まだ発音チェック履歴がありません</td>
                </tr>
              ) : (
                pronAnalytics.users.slice(0, pronListLimit).map((row, idx) => (
                  <tr key={row.user_id} style={{ backgroundColor: idx % 2 === 0 ? 'white' : '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                    <td style={memberTd}>{row.email}</td>
                    <td style={memberTd}><span className={`adm-tier adm-tier-${row.membership_type || 'free'}`}>{getMembershipLabel(row.membership_type)}</span></td>
                    <td className="num" style={memberTd}>{row.checks_total}</td>
                    <td className="num" style={memberTd}>{row.checks_today}</td>
                    <td className="num" style={memberTd}>{row.cantonese_1_count}</td>
                    <td className="num" style={memberTd}>{row.cantonese_2_count}</td>
                    <td className="num" style={memberTd}>{row.mandarin_count}</td>
                    <td className="num" style={memberTd}>{row.pass_rate != null ? `${row.pass_rate}%` : '-'}</td>
                    <td className="num" style={memberTd}>{row.tests_completed}</td>
                    <td className="num" style={memberTd}>{row.avg_score != null ? `${row.avg_score}点` : '-'}</td>
                    <td className="num" style={memberTd}>{row.best_score != null ? `${row.best_score}点` : '-'}</td>
                    <td className="num" style={memberTd}>{row.avg_duration_ms != null ? `${(row.avg_duration_ms / 1000).toFixed(1)}秒` : '-'}</td>
                    <td style={{ ...memberTd, color: 'var(--adm-dim)' }}>{row.last_used_at ? formatCompactDateTime(row.last_used_at) : '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <ExpandListButton
            shown={Math.min(pronListLimit, pronAnalytics.users.length)}
            total={pronAnalytics.users.length}
            onExpand={() => setPronListLimit((current) => current + LIST_PAGE_SIZE)}
            onCollapse={() => setPronListLimit(LIST_PAGE_SIZE)}
          />
        </div>
      </section>

      <section className="adm-sec">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>🛡️ 不正ログイン・攻撃・セキュリティ監視</h2>
          <button
            type="button"
            onClick={fetchSecurityEvents}
            disabled={securityLoading}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: securityLoading ? '#f0a29b' : '#0f7663',
              color: 'white',
              border: 'none',
              borderRadius: '999px',
              minHeight: '40px',
              cursor: securityLoading ? 'wait' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: '600',
            }}
          >
            {securityLoading ? '確認中...' : '監視ログ更新'}
          </button>
        </div>
        {securityError ? <div style={{ color: '#ef4444', marginBottom: '0.75rem' }}>{securityError}</div> : null}
        {securityStats.tableMissing ? (
          <div style={{ padding: '0.9rem 1rem', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #f59e0b', color: '#92400e', fontSize: '0.875rem', marginBottom: '1rem' }}>
            Supabase に <code>security_events</code> テーブルがまだ作成されていません。<code>database/migrations/20261231155000_pronunciation_and_security.sql</code> を Supabase SQL Editor で実行すると不正ログイン・攻撃ログが蓄積されます。
          </div>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          {[
            ['Cloudflare Turnstile', securityStats.posture.turnstileConfigured],
            ['Stripe管理API保護', securityStats.posture.stripeWebhookProtected],
            ['解約API本人検証', securityStats.posture.cancelOwnershipProtected],
            ['発音ツール認証必須', securityStats.posture.pronunciationLoginRequired],
            ['Cronシークレット', securityStats.posture.cronSecretConfigured],
          ].map(([label, ok]) => (
            <span
              key={String(label)}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '999px',
                fontSize: '0.8rem',
                fontWeight: 700,
                backgroundColor: ok ? '#ecfdf5' : '#fef2f2',
                color: ok ? '#065f46' : '#991b1b',
                border: `1px solid ${ok ? '#6ee7b7' : '#fca5a5'}`,
              }}
            >
              {ok ? '✅' : '⚠️'} {String(label)}
            </span>
          ))}
        </div>
        <div className="adm-stats" style={{ marginBottom: '1.25rem' }}>
          <div className="adm-stat">
            <p>24時間のログイン失敗</p>
            <strong>{securityStats.summary.loginFailed24h}</strong>
            <span>直近7日イベント総数 {securityStats.summary.last7dTotal}件</span>
          </div>
          <div className="adm-stat">
            <p>24時間のBot(Turnstile)失敗</p>
            <strong>{securityStats.summary.turnstileFailed24h}</strong>
            <span>異常検知数（24h計） {securityStats.summary.last24hTotal}件</span>
          </div>
          <div className="adm-stat">
            <p>管理APIへの不正アクセス</p>
            <strong style={{ color: securityStats.summary.unauthorizedAdmin24h > 0 ? '#dc2626' : undefined }}>{securityStats.summary.unauthorizedAdmin24h}</strong>
            <span>非管理者/未認証アクセス遮断</span>
          </div>
          <div className="adm-stat">
            <p>API不正試行・上限到達</p>
            <strong>{securityStats.summary.unauthorizedApi24h} / {securityStats.summary.quotaLimitHit24h}</strong>
            <span>不正試行 / 無料上限到達</span>
          </div>
        </div>
        {securityStats.topIps.length > 0 && (
          <div style={{ marginBottom: '1.25rem', overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 0.5rem' }}>高頻度アクセスIP（直近7日）</h3>
            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                  {['IPアドレス', '異常回数', '重要警報', '検知種別', '最終検知'].map((label) => (
                    <th key={label} style={memberTh}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {securityStats.topIps.map((ip, idx) => (
                  <tr key={ip.ip_address} style={{ backgroundColor: idx % 2 === 0 ? 'white' : '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                    <td style={{ ...memberTd, fontFamily: 'monospace' }}>{ip.ip_address}</td>
                    <td className="num" style={{ ...memberTd, fontWeight: ip.count >= 5 ? 800 : 500, color: ip.count >= 5 ? '#dc2626' : undefined }}>{ip.count}</td>
                    <td className="num" style={{ ...memberTd, color: ip.critical_count > 0 ? '#dc2626' : undefined }}>{ip.critical_count}</td>
                    <td style={memberTd}>{ip.types.join(', ')}</td>
                    <td style={{ ...memberTd, color: 'var(--adm-dim)' }}>{formatCompactDateTime(ip.last_seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ overflowX: 'auto' }}>
          <h3 style={{ margin: '0 0 0.5rem' }}>直近のセキュリティイベント</h3>
          <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                {['日時', '重要度', '種別', '対象ID/Email', 'IPアドレス', 'アクセス先', '詳細'].map((label) => (
                  <th key={label} style={memberTh}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {securityStats.recentEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ ...memberTd, textAlign: 'center', color: 'var(--adm-dim)' }}>直近7日間の異常・攻撃ログはありません</td>
                </tr>
              ) : (
                securityStats.recentEvents.map((ev, idx) => (
                  <tr key={ev.id} style={{ backgroundColor: idx % 2 === 0 ? 'white' : '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                    <td style={{ ...memberTd, color: 'var(--adm-dim)' }}>{formatCompactDateTime(ev.created_at)}</td>
                    <td style={memberTd}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          backgroundColor: ev.severity === 'critical' ? '#fee2e2' : ev.severity === 'warn' ? '#fef3c7' : '#e0f2fe',
                          color: ev.severity === 'critical' ? '#991b1b' : ev.severity === 'warn' ? '#92400e' : '#075985',
                        }}
                      >
                        {ev.severity}
                      </span>
                    </td>
                    <td style={{ ...memberTd, fontFamily: 'monospace' }}>{ev.event_type}</td>
                    <td style={memberTd}>{ev.identifier || '-'}</td>
                    <td style={{ ...memberTd, fontFamily: 'monospace' }}>{ev.ip_address}</td>
                    <td style={{ ...memberTd, fontFamily: 'monospace' }}>{ev.path || '-'}</td>
                    <td style={{ ...memberTd, maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={JSON.stringify(ev.detail || {})}>
                      {JSON.stringify(ev.detail || {})}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

        {/* 会員情報一覧 */}
        <div style={{ marginTop: '2rem' }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.6rem'
          }}>
            <h2 style={{
              fontSize: '1.5rem',
              fontWeight: '600',
              margin: 0
            }}>
              会員情報一覧
            </h2>
            <button
              onClick={() => { fetchUsers(); fetchFavoritesCount(); fetchButtonAnalytics(); fetchAnalytics(); fetchSupportMessages(); fetchPronAnalytics(); fetchSecurityEvents(); }}
              style={{
                padding: '0.5rem 1rem',
                backgroundColor: '#e63b2f',
                color: 'white',
                border: 'none',
                borderRadius: '999px',
                minHeight: '40px',
                cursor: 'pointer',
                fontSize: '0.875rem'
              }}
            >
              🔄 更新
            </button>
          </div>

          {loading ? (
            <div style={{
              textAlign: 'center',
              padding: '3rem',
              color: 'var(--adm-dim)'
            }}>
              読み込み中...
            </div>
          ) : users.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '3rem',
              color: 'var(--adm-dim)'
            }}>
              ユーザーが見つかりませんでした
            </div>
          ) : (
            <div style={{
              overflowX: 'auto'
            }}>
              <table style={{
                width: 'max-content',
                minWidth: '100%',
                borderCollapse: 'collapse',
                tableLayout: 'auto',
                fontSize: '0.875rem',
                lineHeight: 1.5
              }}>
                <thead>
                  <tr style={{
                    backgroundColor: '#f9fafb',
                    borderBottom: '1px solid #e5e7eb'
                  }}>
                    {([
                      ['id', 'ID'],
                      ['email', 'Email'],
                      ['username', 'ユーザーネーム'],
                      ['membership_type', '会員種別'],
                      ['subscription_expires_at', '有効期限'],
                      ['favorites', 'お気に入り数'],
                      ['has_password', 'パスワード'],
                      ['last_sign_in_at', '最終ログイン'],
                      ['created_at', '登録日'],
                      ['survey_gender', '性別'],
                      ['survey_residence', '居住地'],
                      ['survey_cantonese_level', '広東語レベル'],
                    ] as Array<[MemberSortKey, string]>).map(([key, label]) => {
                      const active = memberSort.key === key;
                      const mark = !active
                        ? ''
                        : memberDateKeys.has(key)
                          ? (memberSort.dir === 'desc' ? '新しい順' : '古い順')
                          : (memberSort.dir === 'desc' ? '多い' : '少ない');
                      return (
                        <th key={key} style={memberTh}>
                          <button
                            type="button"
                            onClick={() => cycleMemberSort(key)}
                            title="押すたびに 多い → 少ない → リセット"
                            className={active ? 'sort-on' : undefined}
                            style={{ background: 'none', border: 'none', padding: 0, margin: 0, font: 'inherit', fontWeight: 600, color: active ? '#e63b2f' : 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            {label}{mark ? ` ${mark}` : ''}
                          </button>
                        </th>
                      );
                    })}
                    <th style={memberTh}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedMembers.slice(0, memberListLimit).map((u, index) => (
                    <tr
                      key={u.id}
                      style={{
                        backgroundColor: index % 2 === 0 ? 'white' : '#f9fafb',
                        borderBottom: '1px solid #e5e7eb'
                      }}
                    >
                      <td style={{ ...memberTd, color: 'var(--adm-dim)', fontFamily: 'monospace' }}>
                        {u.id.substring(0, 8)}...
                      </td>
                      <td style={{ ...memberTd, color: '#1f2937' }}>
                        {u.email}
                      </td>
                      <td style={memberTd}>
                        {editingUser === u.id ? (
                          <input
                            type="text"
                            value={editForm.username}
                            onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                            style={{
                              padding: '0.15rem 0.35rem',
                              border: '1px solid #d1d5db',
                              borderRadius: '4px',
                              width: '100%',
                              maxWidth: '200px',
                              fontSize: '0.8125rem'
                            }}
                            placeholder="ユーザーネーム"
                          />
                        ) : (
                          <span style={{ color: u.username ? '#1f2937' : '#9ca3af' }}>
                            {u.username || '未設定'}
                          </span>
                        )}
                      </td>
                      <td style={memberTd}>
                        {editingUser === u.id ? (
                          <select
                            value={editForm.membership_type}
                            onChange={(e) => setEditForm({ ...editForm, membership_type: e.target.value })}
                            style={{
                              padding: '0.15rem 0.35rem',
                              border: '1px solid #d1d5db',
                              borderRadius: '4px',
                              fontSize: '0.8125rem'
                            }}
                          >
                            <option value="free">ブロンズ会員</option>
                            <option value="subscription">シルバー会員</option>
                            <option value="lifetime">ゴールド会員</option>
                          </select>
                        ) : (
                          <span className={`adm-tier adm-tier-${u.membership_type || 'free'}`}>{getMembershipLabel(u.membership_type)}</span>
                        )}
                      </td>
                      <td
                        className={u.subscription_expires_at ? (new Date(u.subscription_expires_at) < new Date() ? 'tone-bad' : 'tone-ok') : undefined}
                        style={memberTd}
                      >
                        {u.membership_type === 'subscription' && u.subscription_expires_at ? (
                          <>
                            {new Date(u.subscription_expires_at).toLocaleDateString('ja-JP')}
                            {new Date(u.subscription_expires_at) < new Date() && ' (期限切れ)'}
                          </>
                        ) : u.membership_type === 'lifetime' ? (
                          '無期限'
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="num" style={memberTd}>
                        {favoritesCountMap[u.id] ?? 0}
                      </td>
                      <td className={u.has_password ? 'tone-ok' : 'tone-bad'} style={memberTd}>
                        {u.has_password ? '設定済' : '未設定'}
                      </td>
                      <td style={{ ...memberTd, color: 'var(--adm-dim)' }}>
                        {u.last_sign_in_at 
                          ? formatCompactDateTime(u.last_sign_in_at)
                          : '未ログイン'
                        }
                      </td>
                      <td style={{ ...memberTd, color: 'var(--adm-dim)' }}>
                        {new Date(u.created_at).toLocaleDateString('ja-JP')}
                      </td>
                      <td style={{
                        ...memberTd,
                        color: u.survey_gender ? '#1f2937' : '#9ca3af'
                      }}>
                        {u.survey_gender || '未回答'}
                      </td>
                      <td style={{
                        ...memberTd,
                        color: u.survey_residence ? '#1f2937' : '#9ca3af'
                      }}>
                        {u.survey_residence === '海外' 
                          ? `海外${u.survey_residence_other ? ` (${u.survey_residence_other})` : ''}`
                          : (u.survey_residence || '未回答')}
                      </td>
                      <td style={{
                        ...memberTd,
                        color: u.survey_cantonese_level ? '#1f2937' : '#9ca3af'
                      }}>
                        {u.survey_cantonese_level || '未回答'}
                      </td>
                      <td style={memberTd}>
                        {editingUser === u.id ? (
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              onClick={() => handleSaveEdit(u.id)}
                              style={{
                                padding: '0.25rem 0.75rem',
                                backgroundColor: '#10b981',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '0.75rem'
                              }}
                            >
                              保存
                            </button>
                            <button
                              onClick={handleCancelEdit}
                              style={{
                                padding: '0.25rem 0.75rem',
                                backgroundColor: '#6b7280',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '0.75rem'
                              }}
                            >
                              キャンセル
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleEdit(u)}
                            style={{
                              padding: '0.25rem 0.75rem',
                              backgroundColor: '#0f7663',
                              color: 'white',
                              border: 'none',
                              borderRadius: '999px',
                              cursor: 'pointer',
                              minHeight: '40px',
                              fontSize: '0.875rem'
                            }}
                          >
                            編集
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ExpandListButton
                shown={Math.min(memberListLimit, sortedMembers.length)}
                total={sortedMembers.length}
                onExpand={() => setMemberListLimit((current) => current + LIST_PAGE_SIZE)}
                onCollapse={() => setMemberListLimit(LIST_PAGE_SIZE)}
              />
            </div>
          )}
        </div>

        <section className="adm-sec">
          <h2 style={{ fontSize: '1.25rem', fontWeight: 600, margin: '0 0 1rem' }}>検索された語</h2>
          <p style={{ color: 'var(--adm-dim)', margin: '0 0 1rem' }}>音れんと LINE を合わせた直近の検索です。確定した読みと訳は、辞書を直すまで両方の返信に先に使います。</p>
          {lookupError ? <div style={{ color: '#b91c1c', marginBottom: '0.75rem' }}>{lookupError}</div> : null}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '1rem' }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>同じ入力の回数</div>
              {lookupCounts.length === 0 ? <div style={{ color: 'var(--adm-dim)' }}>まだありません</div> : lookupCounts.map((row) => (
                <div key={row.input} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.35rem 0', borderBottom: '1px solid #e5e7eb' }}>
                  <span>{row.input}</span>
                  <span>{row.count}</span>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>疑い</div>
              {lookupReviews.length === 0 ? <div style={{ color: 'var(--adm-dim)' }}>まだありません</div> : lookupReviews.map((row) => (
                <div key={row.id} style={{ padding: '0.35rem 0', borderBottom: '1px solid #e5e7eb' }}>
                  <div>{row.phrase} / {row.kind === 'translation' ? '訳' : '発音'} / {row.status === 'open' ? '未確認' : row.status === 'confirmed' ? '確定' : '反映済み'}</div>
                  {row.status === 'open' ? (
                    <button type="button" onClick={() => { setConfirmReviewId(row.id); setConfirmPhrase(row.phrase); }} style={{ marginTop: '0.25rem' }}>この語を確定する</button>
                  ) : null}
                  {row.status === 'confirmed' ? (
                    <button type="button" onClick={() => postLookup({ action: 'ship', reviewId: row.id, phrase: row.phrase })} style={{ marginTop: '0.25rem' }}>辞書へ反映済み</button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr>
                  {['日時', '経路', '方向', '入力', '出力', ''].map((label) => (
                    <th key={label} style={{ textAlign: 'left', padding: '0.4rem 0.75rem', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lookupEvents.map((row) => (
                  <tr key={row.id}>
                    <td style={{ padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}>{new Date(row.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Hong_Kong', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td style={{ padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}>{row.route}</td>
                    <td style={{ padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}>{row.direction}</td>
                    <td style={{ padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}>{lookupOneLine(row.input)}</td>
                    <td style={{ padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}>{lookupOneLine(row.output)}</td>
                    <td style={{ padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}>
                      <button type="button" onClick={() => postLookup({ action: 'review', eventId: row.id, phrase: row.input, kind: 'pronunciation' })}>発音</button>
                      <button type="button" onClick={() => postLookup({ action: 'review', eventId: row.id, phrase: row.input, kind: 'translation' })} style={{ marginLeft: '0.35rem' }}>訳</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form
            style={{ marginTop: '1rem', display: 'grid', gap: '0.5rem' }}
            onSubmit={(event) => {
              event.preventDefault();
              const readings = confirmReadings.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
                const [jyutping, ...rest] = line.split(/\s+/);
                return { jyutping, kana: rest.join(' ') };
              }).filter((row) => row.jyutping && row.kana);
              postLookup({
                action: 'confirm',
                reviewId: confirmReviewId || null,
                phrase: confirmPhrase,
                readings,
                japanese: confirmJapanese,
              });
            }}
          >
            <div style={{ fontWeight: 600 }}>確定した読みと訳</div>
            <input value={confirmPhrase} onChange={(event) => setConfirmPhrase(event.target.value)} placeholder="語" />
            <textarea value={confirmReadings} onChange={(event) => setConfirmReadings(event.target.value)} placeholder={'zik1 ジェッ(ク)\nhei3 ヘイ'} rows={4} />
            <input value={confirmJapanese} onChange={(event) => setConfirmJapanese(event.target.value)} placeholder="日本語訳" />
            <button type="submit">確定して両方に反映</button>
          </form>
        </section>

        <section className="adm-sec">
          <h2 style={{ fontSize: '1.25rem', fontWeight: 600, margin: '0 0 1rem' }}>スラング先生へのメール</h2>
          {supportMessages.length === 0 ? (
            <div style={{ color: 'var(--adm-dim)' }}>まだ連絡はありません</div>
          ) : (
            Object.values(supportMessages.reduce<Record<string, typeof supportMessages>>((groups, item) => {
              const list = groups[item.user_id] ?? [];
              list.push(item);
              groups[item.user_id] = list;
              return groups;
            }, {})).map((thread) => {
              const latest = thread[0];
              const ordered = [...thread].reverse();
              return (
                <div key={latest.user_id} className="adm-thread">
                  <div style={{ fontWeight: 700, marginBottom: '0.75rem' }}>
                    {latest.username || '未設定'} / {latest.email || 'メールなし'}
                  </div>
                  {ordered.map((item) => (
                    <div key={item.id} className={item.direction === 'staff' ? 'adm-bubble staff' : 'adm-bubble'}>
                      <div className="adm-muted" style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                        {item.direction === 'staff' ? '返信' : '受信'} {new Date(item.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Hong_Kong' })}
                      </div>
                      {item.body}
                    </div>
                  ))}
                  <textarea
                    value={supportReplies[latest.user_id] || ''}
                    onChange={(event) => setSupportReplies((current) => ({ ...current, [latest.user_id]: event.target.value }))}
                    rows={3}
                    maxLength={2000}
                    placeholder="このユーザーへ返信"
                    style={{ width: '100%', boxSizing: 'border-box', marginTop: '0.5rem', padding: '0.6rem', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '16px', fontFamily: 'inherit' }}
                  />
                  <button
                    type="button"
                    onClick={() => sendSupportReply(latest.user_id)}
                    disabled={supportSending === latest.user_id}
                    style={{ marginTop: '0.5rem', padding: '0.55rem 1rem', backgroundColor: '#e63b2f', color: 'white', border: 'none', borderRadius: '999px', fontWeight: 900, minHeight: '48px', cursor: 'pointer' }}
                  >
                    {supportSending === latest.user_id ? '送信中...' : '返信を送る'}
                  </button>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
