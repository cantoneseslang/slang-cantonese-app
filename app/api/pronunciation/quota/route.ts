import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  getPronunciationQuota,
  PRONUNCIATION_FREE_DAILY_LIMIT,
} from '@/lib/pronunciation-quota';
import { getSupabaseAdmin, isMissingTableError, logSecurityEvent } from '@/lib/security-log';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      if (process.env.NODE_ENV === 'development') {
        return NextResponse.json({
          authenticated: false,
          devBypass: true,
          isPaid: true,
          membershipType: 'dev',
          limited: false,
          allowed: true,
          testAllowed: true,
          dailyCount: 0,
          dailyLimit: -1,
          remaining: -1,
          totalChecks: 0,
          totalTests: 0,
          tableMissing: false,
        });
      }
      await logSecurityEvent({
        request,
        eventType: 'unauthorized_api_access',
        severity: 'warn',
        detail: { reason: 'unauthenticated_pronunciation_quota_get' },
      });
      return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 });
    }

    const quota = await getPronunciationQuota(user);
    return NextResponse.json({
      authenticated: true,
      ...quota,
    });
  } catch (error) {
    console.error('pronunciation quota GET error:', error);
    return NextResponse.json({ error: '利用状況の取得に失敗しました' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      if (process.env.NODE_ENV === 'development') {
        return NextResponse.json({
          authenticated: false,
          devBypass: true,
          allowed: true,
          testAllowed: true,
          isPaid: true,
          remaining: -1,
        });
      }
      await logSecurityEvent({
        request,
        eventType: 'unauthorized_api_access',
        severity: 'warn',
        detail: { reason: 'unauthenticated_pronunciation_quota_post' },
      });
      return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const action = body?.action === 'test_complete' ? 'test_complete' : 'check';
    const language = body?.language === 'mandarin' ? 'mandarin' : 'cantonese';
    const mode =
      body?.mode === 'double' || body?.mode === 'test'
        ? body.mode
        : action === 'test_complete'
          ? 'test'
          : 'single';
    const targetText = typeof body?.targetText === 'string' ? body.targetText.trim().slice(0, 120) : '';
    const passed = typeof body?.passed === 'boolean' ? body.passed : null;
    const score =
      typeof body?.score === 'number' && Number.isFinite(body.score)
        ? Math.max(0, Math.min(100, Math.round(body.score)))
        : null;
    const durationMs =
      typeof body?.durationMs === 'number' && Number.isFinite(body.durationMs)
        ? Math.max(0, Math.min(3600000, Math.round(body.durationMs)))
        : null;

    const quota = await getPronunciationQuota(user);

    if (!quota.isPaid && (action === 'test_complete' || mode === 'test')) {
      await logSecurityEvent({
        request,
        eventType: 'quota_limit_hit',
        severity: 'info',
        userId: user.id,
        identifier: user.email,
        detail: { reason: 'test_paid_only', language, mode },
      });
      return NextResponse.json(
        {
          ...quota,
          allowed: false,
          reason: 'test_paid_only',
          upgradeUrl: '/?open=pricing&plan=subscription',
        },
        { status: 403 }
      );
    }

    if (!quota.isPaid && action === 'check' && !quota.allowed) {
      await logSecurityEvent({
        request,
        eventType: 'quota_limit_hit',
        severity: 'info',
        userId: user.id,
        identifier: user.email,
        detail: {
          reason: 'daily_limit',
          dailyCount: quota.dailyCount,
          dailyLimit: PRONUNCIATION_FREE_DAILY_LIMIT,
        },
      });
      return NextResponse.json(
        {
          ...quota,
          allowed: false,
          reason: 'daily_limit',
          upgradeUrl: '/?open=pricing&plan=subscription',
        },
        { status: 403 }
      );
    }

    const admin = getSupabaseAdmin();
    if (admin && !quota.tableMissing) {
      const { error: insertError } = await admin.from('pronunciation_usage').insert({
        user_id: user.id,
        action,
        language,
        mode,
        target_text: targetText,
        passed,
        score,
        duration_ms: durationMs,
      });
      if (insertError && !isMissingTableError(insertError)) {
        throw insertError;
      }
    }

    const nextDailyCount = action === 'check' ? quota.dailyCount + 1 : quota.dailyCount;
    const nextRemaining = quota.isPaid
      ? -1
      : Math.max(0, PRONUNCIATION_FREE_DAILY_LIMIT - nextDailyCount);

    return NextResponse.json({
      ...quota,
      dailyCount: nextDailyCount,
      remaining: nextRemaining,
      allowed: quota.isPaid || nextDailyCount < PRONUNCIATION_FREE_DAILY_LIMIT,
      totalChecks: action === 'check' ? quota.totalChecks + 1 : quota.totalChecks,
      totalTests: action === 'test_complete' ? quota.totalTests + 1 : quota.totalTests,
    });
  } catch (error) {
    console.error('pronunciation quota POST error:', error);
    return NextResponse.json({ error: '利用記録の保存に失敗しました' }, { status: 500 });
  }
}
