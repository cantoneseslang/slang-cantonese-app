import { NextResponse } from 'next/server';

/**
 * ユーザーネームからメールを返す口は閉じた。
 * ログインは /api/auth/sign-in-username、再設定は /api/auth/reset-by-username。
 */
export async function POST() {
  return NextResponse.json({ error: 'ユーザーが見つかりません' }, { status: 404 });
}
