import { getPublicPlayersPayload } from '@/lib/db/playersPayload'
import PublicPlayersTable from '@/components/people/PublicPlayersTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

export default async function PublicPlayersPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
	const [payload, resolvedSearchParams] = await Promise.all([getPublicPlayersPayload(), searchParams])

	return <PublicPlayersTable payload={payload} initialSearch={toSearchString(resolvedSearchParams)} />
}
