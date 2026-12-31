import { NextResponse } from 'next/server';
import { listActiveOverrides } from '@/lib/lookup-store';

export async function GET() {
  const overrides = await listActiveOverrides();
  return NextResponse.json({ overrides });
}
