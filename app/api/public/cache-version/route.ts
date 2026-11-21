import { NextResponse } from 'next/server'
import { getPublicCacheVersion } from '@/lib/db/publicCache'

// Aktualna wersja public cache — pozwala przeglądarce z wyprzedzeniem pobrać
// wersjonowane dane (np. /api/public/players-payload?v=…) zanim użytkownik wejdzie na stronę.
export async function GET() {
  const version = await getPublicCacheVersion()
  return NextResponse.json({ version }, { headers: { 'Cache-Control': 'no-store' } })
}
