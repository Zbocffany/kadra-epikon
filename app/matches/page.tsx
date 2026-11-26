import PublicMatchesV2 from '@/components/matches/PublicMatchesV2'
import { getPublicCacheVersion } from '@/lib/db/publicCache'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

// Karta Mecze (Kadra V2): szkielet strony od razu, mecze ze wspólnego katalogu (zbiór danych w CDN,
// pobierany z wyprzedzeniem po najechaniu na „Mecze” w menu i wspólny z kartą Piłkarze).
export default async function PublicMatchesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])
  return <PublicMatchesV2 version={version} initialSearch={toSearchString(resolvedSearchParams)} basePath="/matches" />
}
