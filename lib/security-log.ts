import { createClient as createAdminClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

export const ADMIN_EMAILS = ['bestinksalesman@gmail.com'];

export function isAdminUser(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null | undefined): boolean {
  if (!user) return false;
  return ADMIN_EMAILS.includes(user.email || '') || user.user_metadata?.is_admin === true;
}

export function isPaidMember(user: { user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> } | null | undefined): boolean {
  if (!user) return false;
  const membership = user.user_metadata?.membership_type ?? user.app_metadata?.membership_type;
  const expiresAt = user.user_metadata?.subscription_expires_at;
  if (membership === 'lifetime') return true;
  if (membership !== 'subscription') return false;
  if (typeof expiresAt !== 'string' || !expiresAt) return true;
  return new Date(expiresAt).getTime() > Date.now();
}

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createAdminClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message || '');
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

export function extractRequestMeta(request: NextRequest | Request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const realIp = request.headers.get('x-real-ip') || '';
  const ipAddress = (forwarded.split(',')[0] || realIp || 'unknown').trim().slice(0, 120);
  const userAgent = (request.headers.get('user-agent') || '').slice(0, 300);
  let path = '';
  try {
    path = new URL(request.url).pathname;
  } catch {
    path = '';
  }
  return { ipAddress, userAgent, path };
}

export async function logSecurityEvent(params: {
  request?: NextRequest | Request;
  eventType: string;
  severity?: 'info' | 'warn' | 'critical';
  identifier?: string | null;
  userId?: string | null;
  path?: string;
  detail?: Record<string, unknown>;
}) {
  try {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    const meta = params.request ? extractRequestMeta(params.request) : { ipAddress: 'unknown', userAgent: '', path: '' };
    const { error } = await admin.from('security_events').insert({
      event_type: params.eventType,
      severity: params.severity || 'warn',
      identifier: params.identifier ? String(params.identifier).slice(0, 200) : null,
      user_id: params.userId || null,
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
      path: params.path || meta.path,
      detail: params.detail || {},
    });
    if (error && !isMissingTableError(error)) {
      console.error('logSecurityEvent insert error:', error.message);
    }
  } catch (err) {
    console.error('logSecurityEvent error:', err);
  }
}
