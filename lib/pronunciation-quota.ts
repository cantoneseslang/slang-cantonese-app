import { hongKongDayStartIso } from '@/lib/conversion-limits';
import { getSupabaseAdmin, isMissingTableError, isPaidMember } from '@/lib/security-log';

export const PRONUNCIATION_FREE_DAILY_LIMIT = 5;

export interface PronunciationQuotaSummary {
  isPaid: boolean;
  membershipType: string;
  limited: boolean;
  allowed: boolean;
  testAllowed: boolean;
  dailyCount: number;
  dailyLimit: number;
  remaining: number;
  totalChecks: number;
  totalTests: number;
  tableMissing: boolean;
}

export async function getPronunciationQuota(user: {
  id: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
}): Promise<PronunciationQuotaSummary> {
  const paid = isPaidMember(user);
  const membershipType = String(user.user_metadata?.membership_type || user.app_metadata?.membership_type || 'free');
  const admin = getSupabaseAdmin();

  if (!admin) {
    return {
      isPaid: paid,
      membershipType,
      limited: !paid,
      allowed: paid,
      testAllowed: paid,
      dailyCount: 0,
      dailyLimit: paid ? -1 : PRONUNCIATION_FREE_DAILY_LIMIT,
      remaining: paid ? -1 : PRONUNCIATION_FREE_DAILY_LIMIT,
      totalChecks: 0,
      totalTests: 0,
      tableMissing: true,
    };
  }

  const dayStart = hongKongDayStartIso();
  const [dailyRes, totalCheckRes, totalTestRes] = await Promise.all([
    admin
      .from('pronunciation_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('action', 'check')
      .gte('created_at', dayStart),
    admin
      .from('pronunciation_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('action', 'check'),
    admin
      .from('pronunciation_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('action', 'test_complete'),
  ]);

  if (isMissingTableError(dailyRes.error) || isMissingTableError(totalCheckRes.error) || isMissingTableError(totalTestRes.error)) {
    return {
      isPaid: paid,
      membershipType,
      limited: !paid,
      allowed: true,
      testAllowed: paid,
      dailyCount: 0,
      dailyLimit: paid ? -1 : PRONUNCIATION_FREE_DAILY_LIMIT,
      remaining: paid ? -1 : PRONUNCIATION_FREE_DAILY_LIMIT,
      totalChecks: 0,
      totalTests: 0,
      tableMissing: true,
    };
  }

  if (dailyRes.error) throw dailyRes.error;
  if (totalCheckRes.error) throw totalCheckRes.error;
  if (totalTestRes.error) throw totalTestRes.error;

  const dailyCount = dailyRes.count ?? 0;
  const totalChecks = totalCheckRes.count ?? 0;
  const totalTests = totalTestRes.count ?? 0;
  const remaining = paid ? -1 : Math.max(0, PRONUNCIATION_FREE_DAILY_LIMIT - dailyCount);

  return {
    isPaid: paid,
    membershipType,
    limited: !paid,
    allowed: paid || dailyCount < PRONUNCIATION_FREE_DAILY_LIMIT,
    testAllowed: paid,
    dailyCount,
    dailyLimit: paid ? -1 : PRONUNCIATION_FREE_DAILY_LIMIT,
    remaining,
    totalChecks,
    totalTests,
    tableMissing: false,
  };
}
