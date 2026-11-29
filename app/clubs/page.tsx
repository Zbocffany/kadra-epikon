import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicClubsTable from '@/components/clubs/PublicClubsTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

// Karta Kluby (Kadra V2): kluby reprezentantów Polski i zawodników rywali (klub z dnia meczu).
export default async function PublicClubsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

  return <PublicClubsTable version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
