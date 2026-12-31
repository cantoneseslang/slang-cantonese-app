import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { sendSupportMail, supportInboxAddress } from '@/lib/support-mail';

export const maxDuration = 30;

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'ログインが必要です' }, { status: 401 });
  }

  const { data, error } = await adminClient()
    .from('support_messages')
    .select('id, body, direction, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  if (error) {
    return NextResponse.json({ success: false, error: '連絡を読み込めませんでした' }, { status: 500 });
  }

  return NextResponse.json({ success: true, messages: data || [] });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'ログインが必要です' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const message = String(body.message || '').trim();
  if (!message || message.length > 2000) {
    return NextResponse.json({ success: false, error: '2000文字以内で書いてください' }, { status: 400 });
  }
  const kind = body.kind === '不具合報告' || body.kind === '希望要望' ? body.kind : '';
  let attachment: { filename: string; content: Buffer; contentType: string } | undefined;
  const photo = body.photo;
  if (photo && typeof photo.data === 'string') {
    const contentType = String(photo.type || '');
    if (!/^image\/(jpeg|png|webp|gif)$/.test(contentType)) {
      return NextResponse.json({ success: false, error: '写真はJPEG、PNG、WEBP、GIFにしてください' }, { status: 400 });
    }
    const encoded = photo.data.replace(/^data:[^,]*,/, '');
    const content = Buffer.from(encoded, 'base64');
    if (!content.length || content.length > 4 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: '写真は4MB以下にしてください' }, { status: 400 });
    }
    const filename = String(photo.name || 'photo').replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'photo';
    attachment = { filename, content, contentType };
  }

  const username = String(user.user_metadata?.username || '').trim() || '未設定';
  const email = user.email || '';
  const db = adminClient();
  const { data: saved, error } = await db
    .from('support_messages')
    .insert({
      user_id: user.id,
      username,
      email,
      body: message,
      direction: 'user',
    })
    .select('id, body, direction, created_at')
    .single();

  if (error || !saved) {
    return NextResponse.json({ success: false, error: '保存できませんでした' }, { status: 500 });
  }

  try {
    await sendSupportMail({
      to: supportInboxAddress(),
      replyTo: email || undefined,
      subject: kind ? `【カントン語音れん！】${kind}` : '【カントン語音れん！】ユーザーよりコンタクト',
      attachments: attachment ? [attachment] : undefined,
      text: [
        'カントン語音れん！のユーザーから連絡が届きました。',
        '',
        `種別: ${kind || 'なし'}`,
        `ユーザーネーム: ${username}`,
        `メールアドレス: ${email || 'なし'}`,
        attachment ? `写真: ${attachment.filename}` : '写真: なし',
        '',
        '内容:',
        message,
        '',
        `送信日時: ${new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Hong_Kong' })}`,
      ].join('\n'),
    });
  } catch (mailError) {
    console.error('support mail failed', mailError);
    return NextResponse.json({
      success: true,
      mailed: false,
      message: saved,
      error: '画面には残りましたが、メールは届いていません。送信設定のログインが拒否されました。',
    });
  }

  return NextResponse.json({ success: true, mailed: true, message: saved });
}
