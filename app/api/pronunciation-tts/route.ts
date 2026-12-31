import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;

export async function POST(request: NextRequest) {
  try {
    if (process.env.NODE_ENV !== 'development') {
      const supabase = await createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) {
        return NextResponse.json(
          { error: 'ご利用にはログインが必要です' },
          { status: 401 }
        );
      }
    }

    if (!GOOGLE_API_KEY) {
      return NextResponse.json(
        { error: 'GOOGLE_API_KEY is not configured' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const language = body?.language === 'mandarin' ? 'mandarin' : 'cantonese';
    const gender = body?.gender === 'female' ? 'female' : 'male';
    const pinyinPh = typeof body?.pinyinPh === 'string' ? body.pinyinPh.trim() : '';
    const speakingRateRaw = typeof body?.speakingRate === 'number' ? body.speakingRate : null;

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    const voice =
      language === 'mandarin'
        ? {
            languageCode: 'cmn-CN',
            name: gender === 'male' ? 'cmn-CN-Standard-B' : 'cmn-CN-Standard-A',
            ssmlGender: gender === 'male' ? 'MALE' : 'FEMALE',
          }
        : {
            languageCode: 'yue-HK',
            name: gender === 'male' ? 'yue-HK-Standard-B' : 'yue-HK-Standard-C',
            ssmlGender: gender === 'male' ? 'MALE' : 'FEMALE',
          };

    const rate =
      speakingRateRaw !== null && Number.isFinite(speakingRateRaw)
        ? Math.max(0.5, Math.min(1.5, speakingRateRaw))
        : language === 'mandarin'
          ? 1.0
          : gender === 'male'
            ? 0.8
            : 1.0;

    const escapeXml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const input =
      language === 'mandarin' && pinyinPh && !/\s/.test(pinyinPh)
        ? {
            ssml: `<speak><phoneme alphabet="pinyin" ph="${escapeXml(pinyinPh)}">${escapeXml(text)}</phoneme></speak>`,
          }
        : { text };

    const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_API_KEY}`;
    const payload = {
      input,
      voice,
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: rate,
        pitch: language === 'mandarin' ? 0.0 : gender === 'male' ? -6.0 : 0.0,
      },
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: 'Google TTS API error', details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();
    if (!data?.audioContent) {
      return NextResponse.json({ error: 'No audioContent returned' }, { status: 500 });
    }

    return NextResponse.json({ audioContent: data.audioContent });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
