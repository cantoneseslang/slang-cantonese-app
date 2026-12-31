import { createClient } from '@supabase/supabase-js';

export type LookupReading = { jyutping: string; kana: string };

export type LookupOverride = {
  phrase: string;
  readings: LookupReading[];
  japanese: string | null;
};

function adminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function insertLookupEvent(row: {
  route: 'LINE' | '音れん';
  direction: string;
  input: string;
  output: string;
}) {
  const db = adminDb();
  if (!db || !row.input) return;
  const { error } = await db.from('lookup_events').insert({
    route: row.route,
    direction: row.direction || '',
    input: row.input.slice(0, 500),
    output: row.output.slice(0, 1500),
  });
  if (error) console.error('lookup event insert', error.message);
}

export async function listActiveOverrides(): Promise<LookupOverride[]> {
  const db = adminDb();
  if (!db) return [];
  const { data, error } = await db
    .from('lookup_overrides')
    .select('phrase, readings, japanese')
    .eq('active', true);
  if (error || !data) return [];
  return data.map((row) => ({
    phrase: row.phrase,
    readings: Array.isArray(row.readings) ? row.readings : [],
    japanese: row.japanese || null,
  }));
}

export function overrideForPhrase(overrides: LookupOverride[], phrase: string) {
  const compact = phrase.replace(/\s/g, '');
  return overrides.find((row) => row.phrase === compact) || null;
}

export type PhraseExample = {
  cantonese: string;
  japanese: string;
  full: string;
};

function exampleKey(phrase: string): string {
  return phrase.replace(/\s/g, '').slice(0, 200);
}

export async function readPhraseExample(phrase: string): Promise<PhraseExample | null> {
  const db = adminDb();
  const key = exampleKey(phrase);
  if (!db || !key) return null;
  const { data, error } = await db
    .from('phrase_examples')
    .select('cantonese, japanese, full_text')
    .eq('phrase', key)
    .maybeSingle();
  if (error || !data?.cantonese) return null;
  return {
    cantonese: data.cantonese,
    japanese: data.japanese || '',
    full: data.full_text || data.cantonese,
  };
}

export async function savePhraseExample(phrase: string, example: PhraseExample): Promise<void> {
  const db = adminDb();
  const key = exampleKey(phrase);
  if (!db || !key || !example.cantonese) return;
  const { error } = await db.from('phrase_examples').upsert(
    {
      phrase: key,
      cantonese: example.cantonese.slice(0, 500),
      japanese: (example.japanese || '').slice(0, 500),
      full_text: (example.full || example.cantonese).slice(0, 1000),
    },
    { onConflict: 'phrase', ignoreDuplicates: true }
  );
  if (error) console.error('phrase example save', error.message);
}
