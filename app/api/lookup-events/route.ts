import { NextRequest, NextResponse } from 'next/server';
import { insertLookupEvent } from '@/lib/lookup-store';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const token = process.env.LOOKUP_LOG_TOKEN;
  if (!body || !token || body.token !== token || body.route !== 'LINE') {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const input = String(body.input || '').trim();
  if (!input) return NextResponse.json({ ok: false }, { status: 400 });
  await insertLookupEvent({
    route: 'LINE',
    direction: String(body.direction || ''),
    input,
    output: String(body.output || ''),
  });
  return NextResponse.json({ ok: true });
}
