import { NextRequest, NextResponse } from 'next/server';
import { logSecurityEvent } from '@/lib/security-log';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim().slice(0, 120) : '';
  const reason = typeof body?.reason === 'string' ? body.reason.slice(0, 200) : 'email_login_failed';

  await logSecurityEvent({
    request,
    eventType: 'login_failed',
    severity: 'warn',
    identifier: identifier || null,
    detail: { method: 'email_password', reason },
  });

  return NextResponse.json({ recorded: true });
}
