import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicMilestonesTable from '@/components/milestones/PublicMilestonesTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

// Karta Okrągłe liczby (Kadra V2): 100. mecz, 1000. gol, 100. występ… — liczone w przeglądarce z publicznych zbiorów.
export default async function PublicMilestonesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

  return <PublicMilestonesTable version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
