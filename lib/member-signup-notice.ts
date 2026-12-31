import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sendSupportMail } from '@/lib/support-mail';

export const MEMBER_NOTICE_TO = 'hsakon+slangmember@mail.grokbot.com';

const FRESH_MS = 2 * 60 * 60 * 1000;

type NoticeUser = {
  id: string;
  email?: string | null;
  created_at?: string;
  user_metadata?: Record<string, unknown> | null;
};

export function memberSignupNotice(total: number, user: NoticeUser) {
  const meta = user.user_metadata || {};
  const username = String(meta.username || meta.full_name || meta.name || '').trim() || '未設定';
  const when = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Hong_Kong' });
  return {
    subject: `【カントン語音れん！】新規会員登録（累計${total}人）`,
    text: [
      '新規会員登録',
      '',
      `今の累計は ${total} 人です。`,
      '',
      `ユーザーネーム: ${username}`,
      `メールアドレス: ${user.email || 'なし'}`,
      `登録日時: ${when}`,
    ].join('\n'),
  };
}

function adminClient(existing?: SupabaseClient) {
  if (existing) return existing;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

async function countAuthUsers(admin: SupabaseClient) {
  let total = 0;
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const batch = data.users?.length ?? 0;
    total += batch;
    if (batch < 1000) return total;
  }
  throw new Error('会員数の集計が終わりませんでした');
}

export async function notifyFreshMember(user: NoticeUser, existingAdmin?: SupabaseClient) {
  if (!user?.id) return;
  if (user.user_metadata?.signup_notice_sent) return;
  const created = user.created_at ? new Date(user.created_at).getTime() : 0;
  if (!created || Date.now() - created > FRESH_MS) return;

  const admin = adminClient(existingAdmin);
  if (!admin) {
    console.error('member signup notice skipped: supabase admin is not configured');
    return;
  }

  const total = await countAuthUsers(admin);
  const notice = memberSignupNotice(total, user);
  await sendSupportMail({
    to: MEMBER_NOTICE_TO,
    subject: notice.subject,
    text: notice.text,
  });

  const { data: fresh, error: freshError } = await admin.auth.admin.getUserById(user.id);
  if (freshError || !fresh.user) {
    console.error('member signup notice flag failed', freshError);
    return;
  }
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...(fresh.user.user_metadata || {}),
      signup_notice_sent: true,
    },
  });
  if (error) console.error('member signup notice flag failed', error);
}
