import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicRefereesTable from '@/components/people/PublicRefereesTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

export default async function PublicRefereesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
	// Dane nie są wbudowane w HTML — przeglądarka pobiera je z wersjonowanego API (cache w CDN),
	// katalog meczów jest wspólny z kartami Mecze, Piłkarze i Trenerzy.
	const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

	return <PublicRefereesTable version={version} initialSearch={toSearchString(resolvedSearchParams)} />
}
