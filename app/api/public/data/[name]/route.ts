import { NextRequest } from 'next/server'
import { isPublicDatasetName, PUBLIC_DATASETS } from '@/lib/public/data/registry'
import { getPublicDataset } from '@/lib/public/data/server'

// Publiczne zbiory danych (rejestr: lib/public/data/registry.ts), poza HTML stron.
// Adres zawiera wersję danych (?v=) i format (?f=). Odpowiedź trafia do CDN na długo tylko wtedy,
// gdy treść ma dokładnie wersję z adresu i aktualny format — wtedy adres jest niezmienny
// (nowa wersja danych = nowy adres). W pozostałych przypadkach (stara wersja w adresie, stary format
// po wdrożeniu) zwracamy aktualne dane bez zapisu w cache; przeglądarka sama dopasuje wersje zbiorów.
export async function GET(req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  if (!isPublicDatasetName(name)) {
    return Response.json({ error: 'Nieznany zbiór danych' }, { status: 404 })
  }

  const dataset = await getPublicDataset(name)
  const requestedVersion = req.nextUrl.searchParams.get('v')
  const requestedFormat = req.nextUrl.searchParams.get('f')
  const isImmutable = requestedVersion === String(dataset.version) && requestedFormat === String(PUBLIC_DATASETS[name].format)

  return new Response(dataset.json, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(isImmutable
        ? {
            'Cache-Control': 'public, max-age=3600',
            // Steruje wyłącznie cache CDN Vercela (nie trafia do przeglądarki).
            'Vercel-CDN-Cache-Control': 'max-age=31536000',
          }
        : { 'Cache-Control': 'no-store' }),
    },
  })
}
