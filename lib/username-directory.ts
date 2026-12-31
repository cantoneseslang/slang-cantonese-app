import { createClient } from '@/lib/supabase/server';
import { canonicalizeEmail } from '@/lib/gmail';

/** ログイン前のユーザーネーム照合。メールは呼び出し元の外へ出さない。 */
export async function findEmailByUsername(username: string): Promise<string | null> {
  const trimmed = username.trim();
  if (!trimmed || trimmed.includes('@')) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('user_usernames')
    .select('email')
    .eq('username', trimmed)
    .maybeSingle();

  if (error || !data?.email) return null;
  return canonicalizeEmail(String(data.email));
}
