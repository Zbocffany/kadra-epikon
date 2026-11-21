import { getPublicCacheVersion } from '@/lib/db/publicCache'
import PublicPlayersTable from '@/components/people/PublicPlayersTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

export default async function PublicPlayersPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
	// Dane (~1,5 MB) nie są wbudowane w HTML — przeglądarka pobiera je z wersjonowanego API (cache w CDN).
	const [version, resolvedSearchParams] = await Promise.all([getPublicCacheVersion(), searchParams])

	return (
		<PublicPlayersTable
			payloadUrl={`/api/public/players-payload?v=${version}`}
			initialSearch={toSearchString(resolvedSearchParams)}
		/>
	)
}
