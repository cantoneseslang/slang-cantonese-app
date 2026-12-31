import { NextRequest, NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { canonicalizeEmail } from '@/lib/gmail';
import { notifyFreshMember } from '@/lib/member-signup-notice';

const SAVE_FAILED = 'ユーザーネームの保存に失敗しました';

type ExistingRow = { email?: string | null; user_id?: string | null };

function isMissingUserId(error: { message?: string; code?: string }): boolean {
  return error.code === 'PGRST204' || (error.message || '').includes('user_id');
}

async function saveUsernameRow(
  admin: { from: (table: string) => any },
  username: string,
  email: string,
  userId: string
): Promise<{ status: number; message: string } | null> {
  let current: ExistingRow | null = null;
  const { data: existing, error: existingError } = await admin
    .from('user_usernames')
    .select('email, user_id')
    .eq('username', username)
    .maybeSingle();

  if (existingError && isMissingUserId(existingError)) {
    const retry = await admin
      .from('user_usernames')
      .select('email')
      .eq('username', username)
      .maybeSingle();
    if (retry.error) {
      console.error('save-username read:', retry.error);
      return { status: 500, message: SAVE_FAILED };
    }
    current = retry.data;
  } else if (existingError) {
    console.error('save-username read:', existingError);
    return { status: 500, message: SAVE_FAILED };
  } else {
    current = existing;
  }

  if (current) {
    const sameUser = current.user_id
      ? current.user_id === userId
      : canonicalizeEmail(current.email || '') === email;
    if (!sameUser) {
      return { status: 409, message: 'このユーザーネームは使えません' };
    }
  }

  const { error } = await admin.from('user_usernames').upsert(
    { username, email, user_id: userId },
    { onConflict: 'username' }
  );

  if (error && isMissingUserId(error)) {
    const { error: retryError } = await admin
      .from('user_usernames')
      .upsert({ username, email }, { onConflict: 'username' });
    if (retryError) {
      console.error('save-username upsert:', retryError);
      return { status: 500, message: SAVE_FAILED };
    }
  } else if (error) {
    console.error('save-username upsert:', error);
    return { status: 500, message: SAVE_FAILED };
  }

  return null;
}

/**
 * 新規登録直後に user_usernames を書く。
 * セッションがまだ無いことがあるので、Auth に登録済みの本人の id・メール・ユーザーネームと一致するときだけ書く。
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const userId = String(body?.userId || '').trim();
    const username = String(body?.username || '').trim();
    const email = canonicalizeEmail(String(body?.email || ''));

    if (!userId || !username || !email || username.includes('@')) {
      return NextResponse.json(
        { error: 'userId, username, email が必要です' },
        { status: 400 }
      );
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!serviceRoleKey || !supabaseUrl) {
      return NextResponse.json({ error: 'サーバー設定エラー' }, { status: 500 });
    }

    const admin = createAdminClient(supabaseUrl, serviceRoleKey);
    const { data, error: userError } = await admin.auth.admin.getUserById(userId);
    const authUser = data?.user;
    if (userError || !authUser?.email) {
      return NextResponse.json({ error: SAVE_FAILED }, { status: 403 });
    }

    const authEmail = canonicalizeEmail(authUser.email);
    const authUsername = String(authUser.user_metadata?.username || '').trim();
    if (authEmail !== email || authUsername !== username) {
      return NextResponse.json({ error: SAVE_FAILED }, { status: 403 });
    }

    const saveFailure = await saveUsernameRow(admin, username, email, userId);

    try {
      await notifyFreshMember(authUser, admin);
    } catch (noticeError) {
      console.error('member signup notice failed', noticeError);
    }

    if (saveFailure) {
      return NextResponse.json({ error: saveFailure.message }, { status: saveFailure.status });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('save-username:', error);
    return NextResponse.json({ error: SAVE_FAILED }, { status: 500 });
  }
}
