import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

const adminEmails = ['bestinksalesman@gmail.com'];

function adminDb() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !adminEmails.includes(user.email || '')) return null;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return user;
}

export async function GET() {
  if (!await requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 403 });
  }
  const db = adminDb();
  const [{ data: events, error: eventError }, { data: reviews }, { data: overrides }] = await Promise.all([
    db.from('lookup_events').select('id, created_at, route, direction, input, output').order('created_at', { ascending: false }).limit(80),
    db.from('lookup_reviews').select('id, created_at, event_id, phrase, kind, note, status').order('created_at', { ascending: false }).limit(40),
    db.from('lookup_overrides').select('id, phrase, readings, japanese, active').order('created_at', { ascending: false }).limit(40),
  ]);
  if (eventError) {
    return NextResponse.json({ success: false, error: eventError.message }, { status: 500 });
  }
  const counts = new Map<string, { input: string; count: number }>();
  (events || []).forEach((row) => {
    const hit = counts.get(row.input) || { input: row.input, count: 0 };
    hit.count += 1;
    counts.set(row.input, hit);
  });
  return NextResponse.json({
    success: true,
    events: events || [],
    counts: [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 20),
    reviews: reviews || [],
    overrides: overrides || [],
  });
}

export async function POST(request: NextRequest) {
  if (!await requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const db = adminDb();
  const action = body?.action;

  if (action === 'review') {
    const phrase = String(body.phrase || '').trim();
    const kind = body.kind === 'translation' ? 'translation' : 'pronunciation';
    if (!phrase) return NextResponse.json({ success: false, error: '語がありません' }, { status: 400 });
    const { error } = await db.from('lookup_reviews').insert({
      event_id: body.eventId || null,
      phrase,
      kind,
      note: String(body.note || ''),
      status: 'open',
    });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  if (action === 'confirm') {
    const phrase = String(body.phrase || '').replace(/\s/g, '');
    const readings = Array.isArray(body.readings) ? body.readings.filter((row: { jyutping?: string; kana?: string }) => row?.jyutping && row?.kana) : [];
    if (!phrase) return NextResponse.json({ success: false, error: '語がありません' }, { status: 400 });
    if (readings.length && readings.length !== Array.from(phrase).length) {
      return NextResponse.json({ success: false, error: '読みの行数と文字数が違います' }, { status: 400 });
    }
    const { error } = await db.from('lookup_overrides').upsert({
      phrase,
      readings,
      japanese: String(body.japanese || '').trim() || null,
      active: true,
    }, { onConflict: 'phrase' });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    if (body.reviewId) {
      await db.from('lookup_reviews').update({ status: 'confirmed' }).eq('id', body.reviewId);
    }
    return NextResponse.json({ success: true });
  }

  if (action === 'ship') {
    const phrase = String(body.phrase || '').replace(/\s/g, '');
    if (body.reviewId) {
      await db.from('lookup_reviews').update({ status: 'shipped' }).eq('id', body.reviewId);
    }
    if (phrase) {
      await db.from('lookup_overrides').update({ active: false }).eq('phrase', phrase);
    }
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ success: false, error: '不明な操作です' }, { status: 400 });
}
