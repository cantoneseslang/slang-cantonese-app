import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { findEmailByUsername } from '@/lib/username-directory';

const NOT_FOUND = 'ユーザーネームまたはメールアドレスが見つかりません';

function publicAuthError(message: string): string {
  if (message.includes('@')) return 'エラーが発生しました';
  return message;
}

/** ユーザーネームのパスワード再設定。宛先メールは返さない。 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const username = String(body?.username || '').trim();
    if (!username || username.includes('@')) {
      return NextResponse.json({ error: 'ユーザーネームが必要です' }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      return NextResponse.json({ error: 'サーバー設定エラー' }, { status: 500 });
    }

    const email = await findEmailByUsername(username);
    if (!email) {
      return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    }

    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const origin = request.nextUrl.origin;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/reset-password`,
    });
    if (error) {
      return NextResponse.json({ error: publicAuthError(error.message) }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('reset-by-username:', error);
    return NextResponse.json({ error: 'エラーが発生しました' }, { status: 500 });
  }
}
