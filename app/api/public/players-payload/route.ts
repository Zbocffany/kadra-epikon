import { NextRequest, NextResponse } from 'next/server'
import { getPublicPlayersPageData } from '@/lib/db/playersPayload'
import { getPublicCacheVersion } from '@/lib/db/publicCache'
import { splitPlayersPayload } from '@/lib/players/publicPlayersPayload'

// Dane listy piłkarzy poza HTML strony (/players), osobno dla trybu Polska i Rywale (?mode=),
// żeby domyślnie pobierać tylko Polskę (~0,7 MB zamiast ~1,3 MB). Adres zawiera wersję public cache (?v=),
// która rośnie przy każdej zmianie danych (triggery + akcje admina), więc odpowiedź dla
// aktualnej wersji może długo leżeć w CDN — nowa wersja = nowy adres = świeże dane.
export async function GET(req: NextRequest) {
  const [data, version] = await Promise.all([getPublicPlayersPageData(), getPublicCacheVersion()])
  const requestedVersion = req.nextUrl.searchParams.get('v')
  const mode = req.nextUrl.searchParams.get('mode') === 'rivals' ? 'rivals' : 'poland'
  const isCurrent = requestedVersion === String(version)

  const body = {
    payload: splitPlayersPayload(data.payload, mode),
    polandCoachByMatch: mode === 'poland' ? data.polandCoachByMatch : {},
  }

  return NextResponse.json(body, {
    headers: isCurrent
      ? {
          'Cache-Control': 'public, max-age=3600',
          // Steruje wyłącznie cache CDN Vercela (nie trafia do przeglądarki).
          'Vercel-CDN-Cache-Control': 'max-age=31536000',
        }
      : { 'Cache-Control': 'no-store' },
  })
}
