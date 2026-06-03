import { NextResponse } from 'next/server';

export async function GET() {
  const key = process.env.ASSEMBLYAI_API_KEY;
  if (!key) return NextResponse.json({ error: 'Missing API key' }, { status: 500 });

  const res = await fetch(
    'https://agents.assemblyai.com/v1/token?expires_in_seconds=300',
    { headers: { Authorization: `Bearer ${key}` } }
  );

  if (!res.ok) return NextResponse.json({ error: 'Token request failed' }, { status: res.status });
  return NextResponse.json(await res.json());
}
