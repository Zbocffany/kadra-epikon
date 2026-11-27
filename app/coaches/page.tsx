import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicCoachesTable from '@/components/people/PublicCoachesTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

export default async function PublicCoachesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
	// Dane nie są wbudowane w HTML — przeglądarka pobiera je z wersjonowanego API (cache w CDN),
	// katalog meczów jest wspólny z kartami Mecze i Piłkarze.
	const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

	return <PublicCoachesTable version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
