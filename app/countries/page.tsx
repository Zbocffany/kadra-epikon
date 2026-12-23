import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicCountriesTable from '@/components/countries/PublicCountriesTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

// Karta Rywale (Kadra V2; do 2026-12-23 „Kraje”, adres bez zmian): rywale Polski liczeni z katalogu meczów.
export default async function PublicCountriesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

  return <PublicCountriesTable version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
