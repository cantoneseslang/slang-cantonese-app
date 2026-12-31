import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { findEmailByUsername } from '@/lib/username-directory';
import { logSecurityEvent } from '@/lib/security-log';

const NOT_FOUND = 'ユーザーネームまたはメールアドレスが見つかりません';

function publicAuthError(message: string): string {
  if (message.includes('@')) return 'ログインに失敗しました';
  return message;
}

/**
 * ユーザーネームとパスワードでログインする。
 * メールアドレスはレスポンスに含めない。パスワードが一致したときだけセッションを返す。
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!username || !password || username.includes('@')) {
      return NextResponse.json({ error: 'ユーザーネームとパスワードが必要です' }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      return NextResponse.json({ error: 'サーバー設定エラー' }, { status: 500 });
    }

    const email = await findEmailByUsername(username);
    if (!email) {
      await logSecurityEvent({
        request,
        eventType: 'login_failed',
        severity: 'warn',
        identifier: username,
        detail: { method: 'username_password', reason: 'username_not_found' },
      });
      return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    }

    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      await logSecurityEvent({
        request,
        eventType: 'login_failed',
        severity: 'warn',
        identifier: username,
        detail: { method: 'username_password', reason: error?.message || 'invalid_password' },
      });
      return NextResponse.json(
        { error: publicAuthError(error?.message || 'ログインに失敗しました') },
        { status: 401 }
      );
    }

    return NextResponse.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch (error) {
    console.error('sign-in-username:', error);
    return NextResponse.json({ error: 'ログインに失敗しました' }, { status: 500 });
  }
}
