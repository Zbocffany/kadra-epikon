import { unstable_cache } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { getPublicCacheKey } from '@/lib/db/publicCache'
import { getPersonDisplayName } from '@/lib/db/people'
import type { PlayersPayload } from '@/lib/players/publicPlayersPayload'

// Jedno trwające wywołanie RPC współdzielone przez wszystkie części cache w tej instancji funkcji.
// (React `cache()` deduplikuje tylko podczas renderowania strony — w trasie API każda część
// wywoływała osobne, ciężkie RPC: 4 równoległe zapytania zamiast jednego.)
let payloadInFlight: Promise<PlayersPayload> | null = null

function fetchPlayersPayload(): Promise<PlayersPayload> {
  if (!payloadInFlight) {
    payloadInFlight = (async () => {
      const supabase = createServiceRoleClient()
      const { data, error } = await supabase.rpc('get_public_players_payload')
      if (error) throw new Error(`get_public_players_payload: ${error.message}`)
      return data as PlayersPayload
    })().finally(() => {
      payloadInFlight = null
    })
  }
  return payloadInFlight
}

// Paczka z jednego wywołania RPC, ale w cache w czterech częściach,
// żeby każda mieściła się w limicie 2 MB na wpis unstable_cache.
export async function getPublicPlayersPayload(): Promise<PlayersPayload> {
  const keyBase = await getPublicCacheKey('public-people', 'players-payload')
  const options = {
    revalidate: 3600,
    tags: ['public-people', 'public-matches', 'public-cities', 'public-countries', 'public-stadiums'],
  }

  const [meta, matches, people, facts] = await Promise.all([
    unstable_cache(async () => {
      const payload = await fetchPlayersPayload()
      return {
        polandCountryId: payload.polandCountryId,
        countries: payload.countries,
        matchCount: payload.matches.length,
        peopleCount: payload.people.length,
        factCount: payload.facts.length,
      }
    }, [...keyBase, 'meta'], options)(),
    unstable_cache(async () => (await fetchPlayersPayload()).matches, [...keyBase, 'matches'], options)(),
    unstable_cache(async () => (await fetchPlayersPayload()).people, [...keyBase, 'people'], options)(),
    unstable_cache(async () => (await fetchPlayersPayload()).facts, [...keyBase, 'facts'], options)(),
  ])

  // Części z różnych przeliczeń mają inne indeksy — wtedy bierzemy świeżą paczkę w całości.
  if (meta.matchCount !== matches.length || meta.peopleCount !== people.length || meta.factCount !== facts.length) {
    return fetchPlayersPayload()
  }

  return { polandCountryId: meta.polandCountryId, countries: meta.countries, matches, people, facts }
}

// [match_id, team_id, nazwa trenera] — trenerzy obu drużyn we wszystkich meczach.
export type PublicMatchCoachRow = [string, string, string]

// Trenerzy meczów (rola COACH w tbl_Match_Participants). Filtr po role korzysta z indeksu (role, person_id) z 035.
export async function getPublicMatchCoaches(): Promise<PublicMatchCoachRow[]> {
  const key = await getPublicCacheKey('public-people', 'match-coaches')
  return unstable_cache(
    async () => {
      const supabase = createServiceRoleClient()
      const rows: PublicMatchCoachRow[] = []
      const pageSize = 1000
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('tbl_Match_Participants')
          .select('match_id, team_id, person:tbl_People(first_name, last_name, nickname)')
          .eq('role', 'COACH')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1)
        if (error) throw new Error(`getPublicMatchCoaches: ${error.message}`)
        for (const row of data ?? []) {
          const person = Array.isArray(row.person) ? row.person[0] : row.person
          if (row.match_id && row.team_id && person) rows.push([row.match_id, row.team_id, getPersonDisplayName(person)])
        }
        if (!data || data.length < pageSize) break
      }
      return rows
    },
    key,
    { revalidate: 3600, tags: ['public-people', 'public-matches'] }
  )()
}

export type PublicPlayersPageData = {
  payload: PlayersPayload
  // Trener (trenerzy) Polski w danym meczu — do informacji o debiucie.
  polandCoachByMatch: Record<string, string>
}

export async function getPublicPlayersPageData(): Promise<PublicPlayersPageData> {
  const [payload, matchCoaches] = await Promise.all([getPublicPlayersPayload(), getPublicMatchCoaches()])
  const polandTeamByMatch = new Map(payload.matches.map((match) => [match.id, match.poland_team_id]))
  const polandCoachByMatch: Record<string, string> = {}
  for (const [matchId, teamId, name] of matchCoaches) {
    if (polandTeamByMatch.get(matchId) !== teamId) continue
    polandCoachByMatch[matchId] = polandCoachByMatch[matchId] ? `${polandCoachByMatch[matchId]}, ${name}` : name
  }
  return { payload, polandCoachByMatch }
}
