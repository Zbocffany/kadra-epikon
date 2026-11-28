import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicVenuesTable from '@/components/venues/PublicVenuesTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

// Karta Miasta i stadiony w trybie Miasta (ten sam komponent co /stadiums — przełącznik zmienia adres).
export default async function PublicCitiesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

  return <PublicVenuesTable mode="cities" version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
