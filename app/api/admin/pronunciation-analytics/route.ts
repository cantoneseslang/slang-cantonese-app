import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hongKongDayStartIso } from '@/lib/conversion-limits';
import { getSupabaseAdmin, isAdminUser, isMissingTableError, logSecurityEvent } from '@/lib/security-log';

export const maxDuration = 60;

type PronunciationRow = {
  user_id: string;
  action: 'check' | 'test_complete' | 'tts';
  language: 'cantonese' | 'mandarin';
  mode: 'single' | 'double' | 'test';
  target_text: string;
  passed: boolean | null;
  score: number | null;
  duration_ms: number | null;
  created_at: string;
};

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      await logSecurityEvent({ request, eventType: 'unauthorized_admin_access', severity: 'warn', detail: { reason: 'unauthenticated_pronunciation_analytics' } });
      return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 });
    }
    if (!isAdminUser(user)) {
      await logSecurityEvent({ request, eventType: 'unauthorized_admin_access', severity: 'critical', userId: user.id, identifier: user.email, detail: { reason: 'non_admin_pronunciation_analytics' } });
      return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 403 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Service Role Keyが設定されていません' }, { status: 500 });
    }

    const [usersRes, usageRes] = await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      admin
        .from('pronunciation_usage')
        .select('user_id, action, language, mode, target_text, passed, score, duration_ms, created_at')
        .order('created_at', { ascending: false })
        .limit(10000),
    ]);

    if (isMissingTableError(usageRes.error)) {
      return NextResponse.json({
        success: true,
        tableMissing: true,
        summary: { totalChecks: 0, todayChecks: 0, totalTests: 0, avgTestScore: null, activeUsers: 0, passRate: null },
        daily: [],
        users: [],
      });
    }

    if (usageRes.error) {
      throw usageRes.error;
    }

    const authUsers = usersRes.data?.users || [];
    const userMap = new Map<string, { email: string; membership_type: string }>();
    for (const u of authUsers) {
      userMap.set(u.id, {
        email: u.email || u.id,
        membership_type: String(u.user_metadata?.membership_type || 'free'),
      });
    }

    const rows = (usageRes.data || []) as PronunciationRow[];
    const dayStartMs = new Date(hongKongDayStartIso()).getTime();

    const perUser = new Map<string, {
      user_id: string;
      email: string;
      membership_type: string;
      checks_total: number;
      checks_today: number;
      cantonese_1_count: number;
      cantonese_2_count: number;
      mandarin_count: number;
      passed_count: number;
      tests_completed: number;
      score_sum: number;
      best_score: number | null;
      duration_sum: number;
      duration_count: number;
      last_used_at: string | null;
    }>();

    const dailyMap = new Map<string, { day: string; checks: number; tests: number }>();
    const now = new Date();
    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86400000);
      const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
      dailyMap.set(dayKey, { day: dayKey.slice(5), checks: 0, tests: 0 });
    }

    let totalChecks = 0;
    let todayChecks = 0;
    let totalPassed = 0;
    let totalTests = 0;
    let testScoreSum = 0;

    for (const row of rows) {
      if (row.action === 'tts') continue;
      const meta = userMap.get(row.user_id) || { email: row.user_id.slice(0, 8), membership_type: 'free' };
      let entry = perUser.get(row.user_id);
      if (!entry) {
        entry = {
          user_id: row.user_id,
          email: meta.email,
          membership_type: meta.membership_type,
          checks_total: 0,
          checks_today: 0,
          cantonese_1_count: 0,
          cantonese_2_count: 0,
          mandarin_count: 0,
          passed_count: 0,
          tests_completed: 0,
          score_sum: 0,
          best_score: null,
          duration_sum: 0,
          duration_count: 0,
          last_used_at: row.created_at,
        };
        perUser.set(row.user_id, entry);
      }

      const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(row.created_at));
      const dailyBucket = dailyMap.get(dayKey);

      if (row.action === 'check') {
        entry.checks_total += 1;
        totalChecks += 1;
        if (new Date(row.created_at).getTime() >= dayStartMs) {
          entry.checks_today += 1;
          todayChecks += 1;
        }
        if (row.language === 'mandarin') {
          entry.mandarin_count += 1;
        } else if (row.mode === 'double') {
          entry.cantonese_2_count += 1;
        } else {
          entry.cantonese_1_count += 1;
        }
        if (row.passed) {
          entry.passed_count += 1;
          totalPassed += 1;
        }
        if (dailyBucket) dailyBucket.checks += 1;
      } else if (row.action === 'test_complete') {
        entry.tests_completed += 1;
        totalTests += 1;
        if (typeof row.score === 'number') {
          entry.score_sum += row.score;
          testScoreSum += row.score;
          entry.best_score = entry.best_score === null ? row.score : Math.max(entry.best_score, row.score);
        }
        if (typeof row.duration_ms === 'number' && row.duration_ms > 0) {
          entry.duration_sum += row.duration_ms;
          entry.duration_count += 1;
        }
        if (dailyBucket) dailyBucket.tests += 1;
      }
    }

    let cumulative = 0;
    const daily = Array.from(dailyMap.values()).map((d) => {
      cumulative += d.checks + d.tests;
      return { ...d, cumulative };
    });

    const users = Array.from(perUser.values())
      .map((u) => ({
        user_id: u.user_id,
        email: u.email,
        membership_type: u.membership_type,
        checks_total: u.checks_total,
        checks_today: u.checks_today,
        cantonese_1_count: u.cantonese_1_count,
        cantonese_2_count: u.cantonese_2_count,
        mandarin_count: u.mandarin_count,
        pass_rate: u.checks_total > 0 ? Math.round((u.passed_count / u.checks_total) * 100) : null,
        tests_completed: u.tests_completed,
        avg_score: u.tests_completed > 0 ? Math.round(u.score_sum / u.tests_completed) : null,
        best_score: u.best_score,
        avg_duration_ms: u.duration_count > 0 ? Math.round(u.duration_sum / u.duration_count) : null,
        last_used_at: u.last_used_at,
      }))
      .sort((a, b) => (b.checks_total + b.tests_completed * 10) - (a.checks_total + a.tests_completed * 10));

    return NextResponse.json({
      success: true,
      tableMissing: false,
      summary: {
        totalChecks,
        todayChecks,
        totalTests,
        avgTestScore: totalTests > 0 ? Math.round(testScoreSum / totalTests) : null,
        activeUsers: users.length,
        passRate: totalChecks > 0 ? Math.round((totalPassed / totalChecks) * 100) : null,
      },
      daily,
      users,
    });
  } catch (error) {
    console.error('admin pronunciation-analytics error:', error);
    return NextResponse.json({ success: false, error: '発音チェック分析の取得に失敗しました' }, { status: 500 });
  }
}
