import { getPublicMatchCoaches, getPublicPlayersPayload } from '@/lib/db/playersPayload'
import PublicPlayersTable from '@/components/people/PublicPlayersTable'
import { toSearchString } from '@/lib/utils/searchString'
import type { RawSearchParams } from '@/lib/pagination'

export default async function PublicPlayersPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
	const [payload, matchCoaches, resolvedSearchParams] = await Promise.all([
		getPublicPlayersPayload(),
		getPublicMatchCoaches(),
		searchParams,
	])

	// Trener Polski w danym meczu (do informacji o debiucie).
	const polandTeamByMatch = new Map(payload.matches.map((match) => [match.id, match.poland_team_id]))
	const polandCoachByMatch: Record<string, string> = {}
	for (const [matchId, teamId, name] of matchCoaches) {
		if (polandTeamByMatch.get(matchId) !== teamId) continue
		polandCoachByMatch[matchId] = polandCoachByMatch[matchId] ? `${polandCoachByMatch[matchId]}, ${name}` : name
	}

	return (
		<PublicPlayersTable
			payload={payload}
			polandCoachByMatch={polandCoachByMatch}
			initialSearch={toSearchString(resolvedSearchParams)}
		/>
	)
}
