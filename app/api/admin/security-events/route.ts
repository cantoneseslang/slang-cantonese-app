import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseAdmin, isAdminUser, isMissingTableError, logSecurityEvent } from '@/lib/security-log';

export const maxDuration = 60;

type SecurityEventRow = {
  id: string;
  event_type: string;
  severity: 'info' | 'warn' | 'critical';
  identifier: string | null;
  user_id: string | null;
  ip_address: string;
  user_agent: string;
  path: string;
  detail: Record<string, unknown>;
  created_at: string;
};

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      await logSecurityEvent({ request, eventType: 'unauthorized_admin_access', severity: 'warn', detail: { reason: 'unauthenticated_security_events' } });
      return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 });
    }
    if (!isAdminUser(user)) {
      await logSecurityEvent({ request, eventType: 'unauthorized_admin_access', severity: 'critical', userId: user.id, identifier: user.email, detail: { reason: 'non_admin_security_events' } });
      return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 403 });
    }

    const posture = {
      turnstileConfigured: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY),
      stripeWebhookProtected: true,
      cancelOwnershipProtected: true,
      pronunciationLoginRequired: true,
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
    };

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Service Role Keyが設定されていません' }, { status: 500 });
    }

    const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
    const oneDayAgoMs = Date.now() - 86400000;

    const { data, error } = await admin
      .from('security_events')
      .select('id, event_type, severity, identifier, user_id, ip_address, user_agent, path, detail, created_at')
      .gte('created_at', sevenDaysAgoIso)
      .order('created_at', { ascending: false })
      .limit(2000);

    if (isMissingTableError(error)) {
      return NextResponse.json({
        success: true,
        tableMissing: true,
        posture,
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
    }

    if (error) {
      throw error;
    }

    const rows = (data || []) as SecurityEventRow[];
    let last24hTotal = 0;
    let loginFailed24h = 0;
    let turnstileFailed24h = 0;
    let unauthorizedAdmin24h = 0;
    let unauthorizedApi24h = 0;
    let quotaLimitHit24h = 0;

    const ipMap = new Map<string, { ip_address: string; count: number; critical_count: number; last_seen: string; types: Set<string> }>();

    for (const row of rows) {
      const ts = new Date(row.created_at).getTime();
      if (ts >= oneDayAgoMs) {
        last24hTotal += 1;
        if (row.event_type === 'login_failed') loginFailed24h += 1;
        if (row.event_type === 'turnstile_failed' || row.event_type === 'turnstile_missing') turnstileFailed24h += 1;
        if (row.event_type === 'unauthorized_admin_access') unauthorizedAdmin24h += 1;
        if (row.event_type === 'unauthorized_api_access') unauthorizedApi24h += 1;
        if (row.event_type === 'quota_limit_hit') quotaLimitHit24h += 1;
      }

      if (row.event_type !== 'quota_limit_hit') {
        const ip = row.ip_address || 'unknown';
        let ipEntry = ipMap.get(ip);
        if (!ipEntry) {
          ipEntry = { ip_address: ip, count: 0, critical_count: 0, last_seen: row.created_at, types: new Set<string>() };
          ipMap.set(ip, ipEntry);
        }
        ipEntry.count += 1;
        if (row.severity === 'critical') ipEntry.critical_count += 1;
        ipEntry.types.add(row.event_type);
      }
    }

    const topIps = Array.from(ipMap.values())
      .map((item) => ({
        ip_address: item.ip_address,
        count: item.count,
        critical_count: item.critical_count,
        last_seen: item.last_seen,
        types: Array.from(item.types),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    return NextResponse.json({
      success: true,
      tableMissing: false,
      posture,
      summary: {
        last24hTotal,
        last7dTotal: rows.length,
        loginFailed24h,
        turnstileFailed24h,
        unauthorizedAdmin24h,
        unauthorizedApi24h,
        quotaLimitHit24h,
      },
      topIps,
      recentEvents: rows.slice(0, 60),
    });
  } catch (error) {
    console.error('admin security-events error:', error);
    return NextResponse.json({ success: false, error: 'セキュリティログの取得に失敗しました' }, { status: 500 });
  }
}
