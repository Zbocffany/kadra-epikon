import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicStreaksTable from '@/components/streaks/PublicStreaksTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

// Karta Serie (Kadra V2): serie meczów z rzędu — liczone w przeglądarce z publicznych zbiorów (lib/public/streaks).
// Układ karty przyjęty przez użytkownika 2027-01-01; pierwsza zakładka: Drużynowe → Wyniki.
export default async function PublicStreaksPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

  return <PublicStreaksTable version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
