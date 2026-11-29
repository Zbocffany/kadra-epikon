import { unstable_cache } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/db/pagination'
import { clubNameOn, clubOptionNames, type ClubNamePeriod } from '@/lib/clubs/clubName'
import { getPublicCacheKey } from '@/lib/db/publicCache'
import { isInMatchScope, isPublicMatch, isPublicStatsMatch, onlyPublicMatches, PUBLIC_VISIBILITY_CACHE_PART, type MatchScope } from '@/lib/matches/visibility'
import { formatClubWithLocation } from '@/lib/utils/clubLabel'
import { compareEventsChronologically, formatEventMinute } from '@/lib/matches/eventMinute'

type QueryError = { message: string } | null
type QueryResult<T> = { data: T[] | null; error: QueryError }

function isTransientGatewayError(error: QueryError): boolean {
  if (!error?.message) return false
  const msg = error.message.toLowerCase()
  return (
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('bad gateway') ||
    msg.includes('gateway timeout') ||
    msg.includes('<!doctype html>') ||
    msg.includes('fetch failed') ||
    msg.includes('network error') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout')
  )
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function runSelectWithRetry<T>(
  run: () => Promise<QueryResult<T>>,
  maxAttempts = 3
): Promise<QueryResult<T>> {
  let attempt = 1
  let lastResult = await run()

  while (attempt < maxAttempts && isTransientGatewayError(lastResult.error)) {
    await delay(150 * attempt)
    attempt += 1
    lastResult = await run()
  }

  return lastResult
}

function isMissingSchemaObjectMessage(message: string, objectHint: string): boolean {
  const normalized = message.toLowerCase()
  const hint = objectHint.toLowerCase()

  return (
    normalized.includes(hint)
    && (
      normalized.includes('schema cache')
      || normalized.includes('does not exist')
      || normalized.includes('could not find')
      || normalized.includes('not found')
    )
  )
}

export type MatchStatus =
  | 'SCHEDULED'
  | 'FINISHED'
  | 'ABANDONED'
  | 'CANCELLED'

export type ResultType =
  | 'REGULAR_TIME'
  | 'EXTRA_TIME'
  | 'PENALTIES'
  | 'EXTRA_TIME_AND_PENALTIES'
  | 'GOLDEN_GOAL'
  | 'WALKOVER'

export type EditorialStatus =
  | 'DRAFT'
  | 'PARTIAL'
  | 'COMPLETE'
  | 'VERIFIED'

export type MatchParticipantRole = 'PLAYER' | 'COACH' | 'REFEREE'

export type PlayerPosition =
  | 'GOALKEEPER'
  | 'DEFENDER'
  | 'MIDFIELDER'
  | 'ATTACKER'

export type MatchEventType =
  | 'GOAL'
  | 'OWN_GOAL'
  | 'PENALTY_GOAL'
  | 'YELLOW_CARD'
  | 'SECOND_YELLOW_CARD'
  | 'RED_CARD'
  | 'PENALTY_SHOOTOUT_SCORED'
  | 'PENALTY_SHOOTOUT_MISSED'
  | 'PENALTY_SHOOTOUT_SAVED'
  | 'MATCH_PENALTY_SAVED'
  | 'MATCH_PENALTY_MISSED'
  | 'SUBSTITUTION'

export type AdminMatch = {
  id: string
  match_date: string
  match_time: string | null
  match_status: MatchStatus
  result_type: ResultType | null
  walkover_winner_team_id: string | null
  attendance: number | null
  editorial_status: EditorialStatus
  competition_name: string
  match_level_name: string | null
  home_team_name: string
  away_team_name: string
  home_team_fifa_code: string | null
  away_team_fifa_code: string | null
  final_score: string | null
  shootout_score: string | null
}

export type AdminPlayerMatch = AdminMatch & {
  player_team_id: string | null
  player_team_fifa_code: string | null
  player_is_starting: boolean | null
}

export type AdminCoachMatch = AdminMatch & {
  coach_team_id: string | null
  coach_team_fifa_code: string | null
  coach_is_home: boolean | null
}

export type AdminRefereeMatch = AdminMatch & {
  poland_is_home: boolean | null
}

export type AdminMatchDetails = AdminMatch & {
  competition_id: string
  match_level_id: string | null
  home_team_id: string
  away_team_id: string
  home_team_fifa_code: string | null
  away_team_fifa_code: string | null
  match_city_id: string | null
  match_stadium_id: string | null
}

export type AdminCompetitionOption = {
  id: string
  name: string
}

export type AdminMatchLevelOption = {
  id: string
  name: string
}

export type AdminTeamOption = {
  id: string
  label: string
  // Kluby: obecna i dawne nazwy do wyszukiwania + podpowiedź z innymi nazwami (migracja 071).
  searchText?: string
  hint?: string | null
}

export type AdminCityOption = {
  id: string
  name: string
  current_country_fifa_code: string | null
}

export type AdminStadiumOption = {
  id: string
  label: string
  stadium_city_id: string | null
}

export type SquadRole = 'STARTING' | 'BENCH' | 'CALLED_UP'
export const SQUAD_ROLES: readonly SquadRole[] = ['STARTING', 'BENCH', 'CALLED_UP'] as const

export type AdminMatchParticipant = {
  id: string
  team_id: string | null
  person_id: string
  person_name: string
  has_nickname?: boolean
  birth_date: string | null
  role: MatchParticipantRole
  is_starting: boolean | null
  squad_role: SquadRole | null
  is_captain: boolean
  // Trener w zastępstwie (066): mecz liczy się jemu, ale nie przerywa kadencji zastępowanego.
  is_substitute_coach: boolean
  player_position: PlayerPosition | null
  club_team_id: string | null
  club_team_name: string | null
  derived_club_team_name: string | null
  country_code?: string | null
}

export type AdminMatchParticipantPersonOption = {
  id: string
  label: string
  firstName: string
  lastName: string
  nickname: string
  birth_date?: string | null
  represented_country_fifa_code?: string | null
}

export type AdminMatchEvent = {
  id: string
  team_id: string | null
  event_type: MatchEventType
  minute: number | null
  minute_extra: number | null
  primary_person_id: string | null
  secondary_person_id: string | null
  notes: string | null
  event_order: number | null
}

export type PublicPolandPlayerMiniStats = {
  capsBeforeMatch: number
  goalsBeforeMatch: number
  isDebut: boolean
  isFirstGoal: boolean
}

export type AdminMatchFilterOptions = {
  fromDate?: string
  toDate?: string
  status?: MatchStatus
}

export type AdminMatchYearBounds = {
  minYear: number
  maxYear: number
}

export type YearCoachEntry = { personId: string; name: string; matchCount: number }
export type YearAppearanceEntry = { personId: string; name: string; matchCount: number }
export type YearGoalEntry = { personId: string; name: string; goalCount: number }
export type MatchYearStatsData = {
  coaches: Record<string, YearCoachEntry[]>
  topAppearances: Record<string, YearAppearanceEntry[]>
  topScorers: Record<string, YearGoalEntry[]>
}

export type AdminPlayerMatchEventIconName =
  | 'goal'
  | 'ownGoal'
  | 'penaltyGoal'
  | 'missedPenalty'
  | 'savedPenalty'
  | 'yellowCard'
  | 'secondYellowCard'
  | 'redCard'
  | 'substitution'
  | 'assist'

export type AdminPlayerMatchEventIcon = {
  icon_name: AdminPlayerMatchEventIconName
  minute: string | null
  minute_left: boolean
}

export type AdminPlayerMatchEventsByMatchEntry = {
  icons: AdminPlayerMatchEventIcon[]
  played_minutes: number
  is_bench: boolean
}

export type AdminPlayerYearStats = {
  appearance_count: number
  starting_appearance_count: number
  sub_on_count: number
  sub_off_count: number
  bench_count: number
  goal_count: number
  assist_count: number
}

export type AdminCoachYearStats = {
  match_count: number
  win_count: number
  draw_count: number
  loss_count: number
  goals_scored: number
  goals_conceded: number
  points_total: number
  points_per_match: number
}

type MatchParticipantRow = {
  id: string
  team_id: string | null
  person_id: string
  role: MatchParticipantRole
  is_starting: boolean | null
  squad_role: SquadRole | null
  is_captain: boolean | null
  is_substitute_coach: boolean | null
  player_position: PlayerPosition | null
  club_team_id: string | null
}

type PlayerClubSuggestionRow = {
  person_id: string
  club_team_id: string | null
  player_position: PlayerPosition | null
  match_id: string
}

type MatchDateRow = {
  id: string
  match_date: string
}

type MatchParticipantPersonRow = {
  id: string
  first_name: string | null
  last_name: string | null
  nickname: string | null
  birth_date: string | null
}

type PersonTeamPeriodRow = {
  person_id: string
  club_team_id: string
  valid_from: string
  valid_to: string | null
}

type PersonCountryAssignmentRow = {
  person_id: string
  country_id: string
}

type PersonBirthCountryRow = {
  id: string
  birth_country_id: string | null
}

type CountryCodeRow = {
  id: string
  fifa_code: string | null
}

type MatchListRow = {
  id: string
  match_date: string
  match_time: string | null
  match_status: MatchStatus
  result_type: ResultType | null
  walkover_winner_team_id: string | null
  attendance: number | null
  editorial_status: EditorialStatus
  competition_id: string
  home_team_id: string
  away_team_id: string
  home_goals: number
  away_goals: number
  home_goals_ht: number
  away_goals_ht: number
  home_shootout_goals: number
  away_shootout_goals: number
}

type MatchEventRow = {
  id: string
  match_id?: string
  team_id: string | null
  event_type: MatchEventType
  minute: number | null
  minute_extra: number | null
  primary_person_id: string | null
  secondary_person_id: string | null
  notes: string | null
  event_order: number | null
}

// Maximum number of IDs per .in() query to avoid timeouts on large arrays
const CHUNK_SIZE = 80

function buildPersonDisplayName(person: MatchParticipantPersonRow): string {
  const first = person.first_name?.trim() ?? ''
  const last = person.last_name?.trim() ?? ''
  const nickname = person.nickname?.trim() ?? ''
  const fullName = `${first} ${last}`.trim()

  // If both full name and nickname exist, prefer nickname
  if (fullName && nickname) return nickname
  if (nickname) return nickname
  if (fullName) return fullName
  return '—'
}

function getDerivedClubTeamId(
  periods: PersonTeamPeriodRow[],
  matchDate: string
): string | null {
  const matching = periods
    .filter((period) => period.valid_from <= matchDate && (!period.valid_to || period.valid_to >= matchDate))
    .sort((a, b) => b.valid_from.localeCompare(a.valid_from))

  return matching[0]?.club_team_id ?? null
}

function getWalkoverFinalScore(match: Pick<MatchListRow, 'result_type' | 'walkover_winner_team_id' | 'home_team_id' | 'away_team_id'>): string | null {
  if (match.result_type !== 'WALKOVER' || !match.walkover_winner_team_id) return null
  if (match.walkover_winner_team_id === match.home_team_id) return '3:0'
  if (match.walkover_winner_team_id === match.away_team_id) return '0:3'
  return null
}

function sortTeamParticipants(participants: AdminMatchParticipant[]): AdminMatchParticipant[] {
  const roleRank: Record<MatchParticipantRole, number> = {
    PLAYER: 0,
    COACH: 1,
    REFEREE: 2,
  }

  return [...participants].sort((a, b) => {
    if (a.role !== b.role) {
      return roleRank[a.role] - roleRank[b.role]
    }

    if (a.role === 'PLAYER' && b.role === 'PLAYER') {
      const aStartingRank = a.is_starting ? 0 : 1
      const bStartingRank = b.is_starting ? 0 : 1
      if (aStartingRank !== bStartingRank) {
        return aStartingRank - bStartingRank
      }
    }

    return a.person_name.localeCompare(b.person_name, 'pl')
  })
}

// onDate: nazwy klubów z tego dnia (dawne nazwy z tbl_Club_Name_Periods, migracja 071); bez daty — obecne.
async function getTeamDisplayMap(teamIds: string[], onDate: string | null = null): Promise<Map<string, string>> {
  const supabase = createServiceRoleClient()
  type TeamRow = { id: string; country_id: string | null; club_id: string | null }
  type NamedRow = { id: string; name: string }

  if (!teamIds.length) {
    return new Map()
  }

  // Chunk team lookups to avoid timeout on large .in() queries
  const allTeams: TeamRow[] = []
  for (let i = 0; i < teamIds.length; i += CHUNK_SIZE) {
    const { data: teamChunk, error: teamError } = await runSelectWithRetry<TeamRow>(async () =>
      await supabase
        .from('tbl_Teams')
        .select('id, country_id, club_id')
        .in('id', teamIds.slice(i, i + CHUNK_SIZE))
    )
    if (teamError) throw new Error(`tbl_Teams: ${teamError.message}`)
    allTeams.push(...(teamChunk ?? []))
  }

  const teams = allTeams
  const countryIds = [...new Set((teams ?? []).map((t) => t.country_id).filter(Boolean))]
  const clubIds = [...new Set((teams ?? []).map((t) => t.club_id).filter(Boolean))]

  // Chunk club lookups to avoid URL length limit
  const allClubs: NamedRow[] = []
  for (let i = 0; i < clubIds.length; i += CHUNK_SIZE) {
    const { data: clubChunk, error: clubError } = await runSelectWithRetry<NamedRow>(async () =>
      await supabase.from('tbl_Clubs').select('id, name').in('id', clubIds.slice(i, i + CHUNK_SIZE))
    )
    if (clubError && !isTransientGatewayError(clubError)) {
      throw new Error(`tbl_Clubs: ${clubError.message}`)
    }
    allClubs.push(...(clubChunk ?? []))
  }

  const { data: countries, error: countryError } = countryIds.length
    ? await runSelectWithRetry<NamedRow>(async () =>
        await supabase.from('tbl_Countries').select('id, name').in('id', countryIds)
      )
    : { data: [] as NamedRow[], error: null }

  // For transient upstream outages, degrade labels instead of crashing the whole page.
  if (countryError && !isTransientGatewayError(countryError)) {
    throw new Error(`tbl_Countries: ${countryError.message}`)
  }

  const countryMap = new Map(countries?.map((c) => [c.id, c.name]) ?? [])
  const clubMap = new Map(allClubs.map((c) => [c.id, c.name]) ?? [])

  if (onDate && clubIds.length > 0) {
    const periodsByClub = new Map<string, ClubNamePeriod[]>()
    for (let i = 0; i < clubIds.length; i += CHUNK_SIZE) {
      const { data: periodChunk, error: periodError } = await runSelectWithRetry<ClubNamePeriod & { club_id: string }>(async () =>
        await supabase
          .from('tbl_Club_Name_Periods')
          .select('club_id, name, valid_from, valid_to')
          .in('club_id', clubIds.slice(i, i + CHUNK_SIZE))
      )
      if (periodError) {
        // Bez migracji 071 (albo przy chwilowej awarii) zostają obecne nazwy — strona meczu działa dalej.
        if (isMissingSchemaObjectMessage(periodError.message, 'tbl_club_name_periods') || isTransientGatewayError(periodError)) break
        throw new Error(`tbl_Club_Name_Periods: ${periodError.message}`)
      }
      for (const period of periodChunk ?? []) {
        periodsByClub.set(period.club_id, [...(periodsByClub.get(period.club_id) ?? []), period])
      }
    }
    for (const [clubId, name] of clubMap) {
      clubMap.set(clubId, clubNameOn(name, periodsByClub.get(clubId) ?? [], onDate))
    }
  }

  return new Map(
    (teams ?? []).map((t) => [
      t.id,
      t.country_id
        ? (countryMap.get(t.country_id) ?? '—')
        : (t.club_id ? (clubMap.get(t.club_id) ?? '—') : '—'),
    ])
  )
}

async function getTeamCountryFifaCodeMap(teamIds: string[]): Promise<Map<string, string | null>> {
  const supabase = createServiceRoleClient()
  type TeamCountryRow = { id: string; country_id: string | null }
  type CountryRow = { id: string; fifa_code: string | null }

  if (!teamIds.length) {
    return new Map()
  }

  // Chunk team lookups to avoid timeout on large .in() queries
  const allTeams: TeamCountryRow[] = []
  for (let i = 0; i < teamIds.length; i += CHUNK_SIZE) {
    const { data: teamChunk, error: teamError } = await runSelectWithRetry<TeamCountryRow>(async () =>
      await supabase
        .from('tbl_Teams')
        .select('id, country_id')
        .in('id', teamIds.slice(i, i + CHUNK_SIZE))
    )
    if (teamError) throw new Error(`tbl_Teams: ${teamError.message}`)
    allTeams.push(...(teamChunk ?? []))
  }

  const teams = allTeams
  const countryIds = [...new Set((teams ?? []).map((t) => t.country_id).filter(Boolean))]
  const { data: countries, error: countryError } = countryIds.length
    ? await runSelectWithRetry<CountryRow>(async () =>
        await supabase
          .from('tbl_Countries')
          .select('id, fifa_code')
          .in('id', countryIds)
      )
    : { data: [] as CountryRow[], error: null }

  if (countryError && !isTransientGatewayError(countryError)) {
    throw new Error(`tbl_Countries: ${countryError.message}`)
  }

  const countryFifaMap = new Map((countries ?? []).map((c) => [c.id, c.fifa_code ?? null]))

  return new Map(
    (teams ?? []).map((t) => [
      t.id,
      t.country_id ? (countryFifaMap.get(t.country_id) ?? null) : null,
    ])
  )
}

/**
 * Returns all matches for the admin list, sorted by match_date descending.
 *
 * Data is assembled from three separate fetches to avoid PostgREST
 * FK-ambiguity issues (two FK columns from tbl_Matches → tbl_Teams).
 * Score helper columns are maintained from tbl_Match_Events by database triggers.
 */
export async function getAdminMatches(options?: AdminMatchFilterOptions): Promise<AdminMatch[]> {
  const supabase = createServiceRoleClient()

  // 1. Fetch Matches
  let matchesQuery = supabase
    .from('tbl_Matches')
    .select(
      'id, match_date, match_time, match_status, result_type, editorial_status, competition_id, home_team_id, away_team_id'
      + ', walkover_winner_team_id, attendance, home_goals, away_goals, home_goals_ht, away_goals_ht, home_shootout_goals, away_shootout_goals'
    )

  if (options?.status) {
    matchesQuery = matchesQuery.eq('match_status', options.status)
  }
  if (options?.fromDate) {
    matchesQuery = matchesQuery.gte('match_date', options.fromDate)
  }
  if (options?.toDate) {
    matchesQuery = matchesQuery.lte('match_date', options.toDate)
  }

  const { data: matches, error: matchError } = await matchesQuery
    .order('match_date', { ascending: false })
    .order('match_time', { ascending: false })
    .order('id', { ascending: false })

  if (matchError) throw new Error(`tbl_Matches: ${matchError.message}`)
  if (!matches?.length) return []

  return mapAdminMatches(supabase, matches as unknown as MatchListRow[])
}

/**
 * Public list view — cached for 30 min per period key.
 * Key includes serialised options so different decades don't share cache entries.
 */
export async function getCachedPublicMatches(options?: AdminMatchFilterOptions): Promise<AdminMatch[]> {
  const key = options ? JSON.stringify(options) : 'all'
  const cacheKey = await getPublicCacheKey('public-matches', key, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => onlyPublicMatches(await getAdminMatches(options)),
    cacheKey,
    { revalidate: 1800 }
  )()
}

export async function getAdminMatchesList(): Promise<{ matches: AdminMatch[]; yearStats: MatchYearStatsData }> {
  const supabase = createServiceRoleClient()
  const { data, error } = await supabase.rpc('get_admin_matches_list')
  if (error) throw new Error(`get_admin_matches_list: ${error.message}`)

  type StatRow = { year: string; personId: string; name: string; count: number }
  const payload = (data ?? {}) as {
    matches?: AdminMatch[]
    coaches?: StatRow[]
    topAppearances?: StatRow[]
    topScorers?: StatRow[]
  }

  function groupByYear(rows: StatRow[] | undefined, limit?: number): Record<string, StatRow[]> {
    const grouped: Record<string, StatRow[]> = {}
    for (const row of rows ?? []) (grouped[row.year] ??= []).push(row)
    for (const year of Object.keys(grouped)) {
      grouped[year].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pl'))
      if (limit) grouped[year] = grouped[year].slice(0, limit)
    }
    return grouped
  }

  const mapEntries = <T,>(grouped: Record<string, StatRow[]>, toEntry: (row: StatRow) => T) =>
    Object.fromEntries(Object.entries(grouped).map(([year, rows]) => [year, rows.map(toEntry)]))

  return {
    matches: payload.matches ?? [],
    yearStats: {
      coaches: mapEntries(groupByYear(payload.coaches), (r) => ({ personId: r.personId, name: r.name, matchCount: r.count })),
      topAppearances: mapEntries(groupByYear(payload.topAppearances, 2), (r) => ({ personId: r.personId, name: r.name, matchCount: r.count })),
      topScorers: mapEntries(groupByYear(payload.topScorers, 3), (r) => ({ personId: r.personId, name: r.name, goalCount: r.count })),
    },
  }
}

export async function getAdminMatchesForPlayer(personId: string): Promise<AdminPlayerMatch[]> {
  const supabase = createServiceRoleClient()

  const { data: participations, error: participationsError } = await supabase
    .from('tbl_Match_Participants')
    .select('match_id, team_id, is_starting')
    .eq('role', 'PLAYER')
    .eq('person_id', personId)

  if (participationsError) {
    throw new Error(`tbl_Match_Participants: ${participationsError.message}`)
  }
  if (!participations?.length) {
    return []
  }

  const allMatchIds = [...new Set(participations.map((p) => p.match_id as string))]
  if (!allMatchIds.length) {
    return []
  }

  const { data: matches, error: matchesError } = await supabase
    .from('tbl_Matches')
    .select('id, match_date, match_time, match_status, result_type, walkover_winner_team_id, attendance, editorial_status, competition_id, home_team_id, away_team_id, home_goals, away_goals, home_goals_ht, away_goals_ht, home_shootout_goals, away_shootout_goals')
    .in('id', allMatchIds)
    .order('match_date', { ascending: false })
    .order('match_time', { ascending: false })
    .order('id', { ascending: false })

  if (matchesError) {
    throw new Error(`tbl_Matches: ${matchesError.message}`)
  }
  if (!matches?.length) {
    return []
  }

  const playerParticipationByMatchId = new Map(
    participations.map((participation) => [
      participation.match_id as string,
      {
        teamId: (participation.team_id as string | null | undefined) ?? null,
        isStarting: (participation.is_starting as boolean | null | undefined) ?? null,
      },
    ])
  )

  const playerTeamIds = [...new Set(
    participations
      .map((participation) => (participation.team_id as string | null | undefined) ?? null)
      .filter((teamId): teamId is string => Boolean(teamId))
  )]
  const playerTeamFifaCodeMap = await getTeamCountryFifaCodeMap(playerTeamIds)
  const adminMatches = await mapAdminMatches(supabase, matches as MatchListRow[])

  return adminMatches.map((match) => {
    const playerParticipation = playerParticipationByMatchId.get(match.id)

    return {
      ...match,
      player_team_id: playerParticipation?.teamId ?? null,
      player_team_fifa_code: playerParticipation?.teamId
        ? (playerTeamFifaCodeMap.get(playerParticipation.teamId) ?? null)
        : null,
      player_is_starting: playerParticipation?.isStarting ?? null,
    }
  })
}

export async function getPublicMatchesForPlayer(personId: string): Promise<AdminPlayerMatch[]> {
  const cacheKey = await getPublicCacheKey('public-player-matches', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => onlyPublicMatches(await getAdminMatchesForPlayer(personId)),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getAdminMatchesForCoach(personId: string): Promise<AdminCoachMatch[]> {
  const supabase = createServiceRoleClient()

  const { data: participations, error: participationsError } = await supabase
    .from('tbl_Match_Participants')
    .select('match_id, team_id')
    .eq('role', 'COACH')
    .eq('person_id', personId)

  if (participationsError) {
    throw new Error(`tbl_Match_Participants (coach matches): ${participationsError.message}`)
  }
  if (!participations?.length) {
    return []
  }

  const allMatchIds = [...new Set(participations.map((p) => p.match_id as string))]
  if (!allMatchIds.length) {
    return []
  }

  const { data: matches, error: matchesError } = await supabase
    .from('tbl_Matches')
    .select('id, match_date, match_time, match_status, result_type, walkover_winner_team_id, attendance, editorial_status, competition_id, home_team_id, away_team_id, home_goals, away_goals, home_goals_ht, away_goals_ht, home_shootout_goals, away_shootout_goals')
    .in('id', allMatchIds)
    .order('match_date', { ascending: false })
    .order('match_time', { ascending: false })
    .order('id', { ascending: false })

  if (matchesError) {
    throw new Error(`tbl_Matches (coach matches): ${matchesError.message}`)
  }
  if (!matches?.length) {
    return []
  }

  const coachTeamIdByMatchId = new Map(
    participations.map((participation) => [
      participation.match_id as string,
      (participation.team_id as string | null | undefined) ?? null,
    ])
  )

  const coachTeamIds = [...new Set(
    participations
      .map((participation) => (participation.team_id as string | null | undefined) ?? null)
      .filter((teamId): teamId is string => Boolean(teamId))
  )]
  const coachTeamFifaCodeMap = await getTeamCountryFifaCodeMap(coachTeamIds)
  const adminMatches = await mapAdminMatches(supabase, matches as MatchListRow[])
  const matchTeamsById = new Map(
    (matches as MatchListRow[]).map((match) => [
      match.id,
      {
        homeTeamId: match.home_team_id,
        awayTeamId: match.away_team_id,
      },
    ])
  )

  return adminMatches.map((match) => {
    const coachTeamId = coachTeamIdByMatchId.get(match.id) ?? null
    const matchTeams = matchTeamsById.get(match.id)
    const coachIsHome = coachTeamId && matchTeams
      ? (coachTeamId === matchTeams.homeTeamId ? true : coachTeamId === matchTeams.awayTeamId ? false : null)
      : null

    return {
      ...match,
      coach_team_id: coachTeamId,
      coach_team_fifa_code: coachTeamId
        ? (coachTeamFifaCodeMap.get(coachTeamId) ?? null)
        : null,
      coach_is_home: coachIsHome,
    }
  })
}

export async function getPublicMatchesForCoach(personId: string): Promise<AdminCoachMatch[]> {
  const cacheKey = await getPublicCacheKey('public-coach-matches', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => onlyPublicMatches(await getAdminMatchesForCoach(personId)),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getAdminMatchesForReferee(personId: string): Promise<AdminRefereeMatch[]> {
  const supabase = createServiceRoleClient()

  const { data: participations, error: participationsError } = await supabase
    .from('tbl_Match_Participants')
    .select('match_id')
    .eq('role', 'REFEREE')
    .eq('person_id', personId)

  if (participationsError) {
    throw new Error(`tbl_Match_Participants (referee matches): ${participationsError.message}`)
  }
  if (!participations?.length) {
    return []
  }

  const allMatchIds = [...new Set(participations.map((p) => p.match_id as string))]
  if (!allMatchIds.length) {
    return []
  }

  const { data: matches, error: matchesError } = await supabase
    .from('tbl_Matches')
    .select('id, match_date, match_time, match_status, result_type, walkover_winner_team_id, attendance, editorial_status, competition_id, home_team_id, away_team_id, home_goals, away_goals, home_goals_ht, away_goals_ht, home_shootout_goals, away_shootout_goals')
    .in('id', allMatchIds)
    .order('match_date', { ascending: false })
    .order('match_time', { ascending: false })
    .order('id', { ascending: false })

  if (matchesError) {
    throw new Error(`tbl_Matches (referee matches): ${matchesError.message}`)
  }
  if (!matches?.length) {
    return []
  }

  const adminMatches = await mapAdminMatches(supabase, matches as MatchListRow[])

  return adminMatches.map((match) => ({
    ...match,
    poland_is_home: match.home_team_fifa_code === 'POL'
      ? true
      : match.away_team_fifa_code === 'POL'
        ? false
        : null,
  }))
}

export async function getPublicMatchesForReferee(personId: string): Promise<AdminRefereeMatch[]> {
  const cacheKey = await getPublicCacheKey('public-referee-matches', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => onlyPublicMatches(await getAdminMatchesForReferee(personId)),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

function parseGoalsFromFinalScore(finalScore: string | null): { homeGoals: number; awayGoals: number } | null {
  if (!finalScore) return null

  const scoreMatch = finalScore.match(/(\d+)\s*[:\-]\s*(\d+)/)
  if (!scoreMatch) return null

  return {
    homeGoals: Number(scoreMatch[1]),
    awayGoals: Number(scoreMatch[2]),
  }
}

export async function getAdminCoachYearStats(personId: string, scope: MatchScope = {}): Promise<Record<string, AdminCoachYearStats>> {
  const coachMatches = (await getAdminMatchesForCoach(personId))
    .filter((match) => isInMatchScope(scope, match.editorial_status, match.match_status))
  if (!coachMatches.length) return {}

  const result: Record<string, AdminCoachYearStats> = {}
  const ensureYear = (year: string): AdminCoachYearStats => {
    if (!result[year]) {
      result[year] = {
        match_count: 0,
        win_count: 0,
        draw_count: 0,
        loss_count: 0,
        goals_scored: 0,
        goals_conceded: 0,
        points_total: 0,
        points_per_match: 0,
      }
    }
    return result[year]
  }

  for (const match of coachMatches) {
    if (match.result_type === 'WALKOVER') continue

    const year = match.match_date.slice(0, 4)
    const stats = ensureYear(year)
    stats.match_count += 1

    const parsedScore = parseGoalsFromFinalScore(match.final_score)
    if (!parsedScore || match.coach_is_home === null) continue

    const goalsFor = match.coach_is_home ? parsedScore.homeGoals : parsedScore.awayGoals
    const goalsAgainst = match.coach_is_home ? parsedScore.awayGoals : parsedScore.homeGoals

    stats.goals_scored += goalsFor
    stats.goals_conceded += goalsAgainst

    if (goalsFor > goalsAgainst) {
      stats.win_count += 1
      stats.points_total += 3
    } else if (goalsFor === goalsAgainst) {
      stats.draw_count += 1
      stats.points_total += 1
    } else {
      stats.loss_count += 1
    }
  }

  for (const year of Object.keys(result)) {
    const stats = result[year]
    stats.points_per_match = stats.match_count > 0
      ? Number((stats.points_total / stats.match_count).toFixed(2))
      : 0
  }

  return result
}

export async function getPublicCoachYearStats(personId: string): Promise<Record<string, AdminCoachYearStats>> {
  const cacheKey = await getPublicCacheKey('public-coach-year-stats', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => getAdminCoachYearStats(personId, { publicOnly: true }),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getAdminRefereeYearStats(personId: string, scope: MatchScope = {}): Promise<Record<string, AdminCoachYearStats>> {
  const refereeMatches = (await getAdminMatchesForReferee(personId))
    .filter((match) => isInMatchScope(scope, match.editorial_status, match.match_status))
  if (!refereeMatches.length) return {}

  const result: Record<string, AdminCoachYearStats> = {}
  const ensureYear = (year: string): AdminCoachYearStats => {
    if (!result[year]) {
      result[year] = {
        match_count: 0,
        win_count: 0,
        draw_count: 0,
        loss_count: 0,
        goals_scored: 0,
        goals_conceded: 0,
        points_total: 0,
        points_per_match: 0,
      }
    }
    return result[year]
  }

  for (const match of refereeMatches) {
    if (match.result_type === 'WALKOVER') continue

    const year = match.match_date.slice(0, 4)
    const stats = ensureYear(year)
    stats.match_count += 1

    const parsedScore = parseGoalsFromFinalScore(match.final_score)
    if (!parsedScore || match.poland_is_home === null) continue

    const goalsFor = match.poland_is_home ? parsedScore.homeGoals : parsedScore.awayGoals
    const goalsAgainst = match.poland_is_home ? parsedScore.awayGoals : parsedScore.homeGoals

    stats.goals_scored += goalsFor
    stats.goals_conceded += goalsAgainst

    if (match.result_type === 'PENALTIES' || match.result_type === 'EXTRA_TIME_AND_PENALTIES') {
      stats.draw_count += 1
      stats.points_total += 1
    } else if (goalsFor > goalsAgainst) {
      stats.win_count += 1
      stats.points_total += 3
    } else if (goalsFor === goalsAgainst) {
      stats.draw_count += 1
      stats.points_total += 1
    } else {
      stats.loss_count += 1
    }
  }

  for (const year of Object.keys(result)) {
    const stats = result[year]
    stats.points_per_match = stats.match_count > 0
      ? Number((stats.points_total / stats.match_count).toFixed(2))
      : 0
  }

  return result
}

export async function getPublicRefereeYearStats(personId: string): Promise<Record<string, AdminCoachYearStats>> {
  const cacheKey = await getPublicCacheKey('public-referee-year-stats', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => getAdminRefereeYearStats(personId, { publicOnly: true }),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getPublicPlayerGoalsByYear(personId: string): Promise<Record<string, number>> {
  const cacheKey = await getPublicCacheKey('public-player-goals-year', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => getAdminPlayerGoalsByYear(personId, { publicOnly: true }),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getAdminPlayerGoalsByYear(personId: string, scope: MatchScope = {}): Promise<Record<string, number>> {
  const supabase = createServiceRoleClient()

  const { data: goalEvents, error: goalEventsError } = await supabase
    .from('tbl_Match_Events')
    .select('match_id')
    .in('event_type', ['GOAL', 'PENALTY_GOAL'])
    .eq('primary_person_id', personId)

  if (goalEventsError) {
    throw new Error(`tbl_Match_Events (player goals): ${goalEventsError.message}`)
  }
  if (!goalEvents?.length) {
    return {}
  }

  const goalsPerMatchId = new Map<string, number>()
  for (const event of goalEvents) {
    const matchId = event.match_id as string
    goalsPerMatchId.set(matchId, (goalsPerMatchId.get(matchId) ?? 0) + 1)
  }

  const matchIds = [...goalsPerMatchId.keys()]
  const CHUNK_SIZE = 80
  const yearGoals: Record<string, number> = {}

  for (let i = 0; i < matchIds.length; i += CHUNK_SIZE) {
    const batch = matchIds.slice(i, i + CHUNK_SIZE)
    const { data: matches, error: matchesError } = await supabase
      .from('tbl_Matches')
      .select('id, match_date, editorial_status, match_status')
      .in('id', batch)

    if (matchesError) {
      throw new Error(`tbl_Matches (player goals by year): ${matchesError.message}`)
    }

    for (const match of matches ?? []) {
      if (!isInMatchScope(scope, match.editorial_status as string | null, match.match_status as string | null)) continue
      const matchId = match.id as string
      const year = (match.match_date as string).slice(0, 4)
      const goalsInMatch = goalsPerMatchId.get(matchId) ?? 0
      yearGoals[year] = (yearGoals[year] ?? 0) + goalsInMatch
    }
  }

  return yearGoals
}

function getPlayerEventIconName(eventType: MatchEventType): AdminPlayerMatchEventIconName | null {
  if (eventType === 'GOAL') return 'goal'
  if (eventType === 'OWN_GOAL') return 'ownGoal'
  if (eventType === 'PENALTY_GOAL' || eventType === 'PENALTY_SHOOTOUT_SCORED') return 'penaltyGoal'
  if (eventType === 'PENALTY_SHOOTOUT_MISSED' || eventType === 'MATCH_PENALTY_MISSED') return 'missedPenalty'
  if (eventType === 'PENALTY_SHOOTOUT_SAVED' || eventType === 'MATCH_PENALTY_SAVED') return 'savedPenalty'
  if (eventType === 'YELLOW_CARD') return 'yellowCard'
  if (eventType === 'SECOND_YELLOW_CARD') return 'secondYellowCard'
  if (eventType === 'RED_CARD') return 'redCard'
  if (eventType === 'SUBSTITUTION') return 'substitution'
  return null
}

export async function getPublicPlayerMatchEventsByMatch(
  personId: string,
  matchIds: string[]
): Promise<Record<string, AdminPlayerMatchEventsByMatchEntry>> {
  const normalizedMatchIds = [...new Set(matchIds)].sort()
  const cacheKey = await getPublicCacheKey('public-player-events', personId, ...normalizedMatchIds)

  return unstable_cache(
    async () => getAdminPlayerMatchEventsByMatch(personId, normalizedMatchIds),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getAdminPlayerMatchEventsByMatch(
  personId: string,
  matchIds: string[]
): Promise<Record<string, AdminPlayerMatchEventsByMatchEntry>> {
  const supabase = createServiceRoleClient()

  if (!matchIds.length) {
    return {}
  }

  const uniqueMatchIds = [...new Set(matchIds)]
  const CHUNK_SIZE = 80

  const allPrimaryEvents: MatchEventRow[] = []
  const allSecondaryEvents: MatchEventRow[] = []

  for (let i = 0; i < uniqueMatchIds.length; i += CHUNK_SIZE) {
    const batch = uniqueMatchIds.slice(i, i + CHUNK_SIZE)

    const [primaryEvents, secondaryEvents] = await Promise.all([
      fetchAllRows<MatchEventRow>((from, to) =>
        supabase
          .from('tbl_Match_Events')
          .select('id, match_id, event_type, minute, minute_extra, event_order, primary_person_id, secondary_person_id, team_id, notes')
          .eq('primary_person_id', personId)
          .in('match_id', batch)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllRows<MatchEventRow>((from, to) =>
        supabase
          .from('tbl_Match_Events')
          .select('id, match_id, event_type, minute, minute_extra, event_order, primary_person_id, secondary_person_id, team_id, notes')
          .eq('secondary_person_id', personId)
          .in('match_id', batch)
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ])

    allPrimaryEvents.push(...primaryEvents)
    allSecondaryEvents.push(...secondaryEvents)
  }

  const result: Record<string, AdminPlayerMatchEventsByMatchEntry> = {}
  const append = (matchId: string, icon: AdminPlayerMatchEventIcon) => {
    if (!result[matchId]) {
      result[matchId] = {
        icons: [],
        played_minutes: 0,
        is_bench: false,
      }
    }
    result[matchId].icons.push(icon)
  }

  for (const event of allPrimaryEvents.sort(compareEventsChronologically)) {
    if (!event.match_id) continue
    const iconName = getPlayerEventIconName(event.event_type)
    if (!iconName) continue
    append(event.match_id, {
      icon_name: iconName,
      minute: event.event_type === 'SUBSTITUTION' ? formatEventMinute(event) : null,
      minute_left: false,
    })
  }

  for (const event of allSecondaryEvents.sort(compareEventsChronologically)) {
    if (!event.match_id) continue

    if (event.event_type === 'GOAL' || event.event_type === 'OWN_GOAL') {
      append(event.match_id, {
        icon_name: 'assist',
        minute: null,
        minute_left: false,
      })
      continue
    }

    const iconName = getPlayerEventIconName(event.event_type)
    if (!iconName) continue

    append(event.match_id, {
      icon_name: iconName,
      minute: event.event_type === 'SUBSTITUTION' ? formatEventMinute(event) : null,
      minute_left: true,
    })
  }

  type ParticipationRow = { match_id: string; is_starting: boolean | null }
  const allParticipations: ParticipationRow[] = []
  for (let i = 0; i < uniqueMatchIds.length; i += CHUNK_SIZE) {
    const batch = uniqueMatchIds.slice(i, i + CHUNK_SIZE)
    const rows = await fetchAllRows<ParticipationRow>((from, to) =>
      supabase
        .from('tbl_Match_Participants')
        .select('match_id, is_starting')
        .eq('role', 'PLAYER')
        .eq('person_id', personId)
        .in('match_id', batch)
        .order('id', { ascending: true })
        .range(from, to)
    )
    allParticipations.push(...rows)
  }
  const participationsData: ParticipationRow[] = allParticipations

  type MatchResultTypeRow = { id: string; result_type: string | null }
  const resultTypeByMatchId = new Map<string, string | null>()
  for (let i = 0; i < uniqueMatchIds.length; i += CHUNK_SIZE) {
    const batch = uniqueMatchIds.slice(i, i + CHUNK_SIZE)
    const { data: matchesData, error: matchesError } = await supabase
      .from('tbl_Matches')
      .select('id, result_type')
      .in('id', batch)

    if (matchesError) {
      throw new Error(`tbl_Matches (player match minutes): ${matchesError.message}`)
    }

    for (const row of (matchesData ?? []) as MatchResultTypeRow[]) {
      resultTypeByMatchId.set(row.id, row.result_type)
    }
  }

  const subOnByMatchId = new Map<string, { minute: number; minute_extra: number | null }>()
  const subOffByMatchId = new Map<string, { minute: number; minute_extra: number | null }>()

  for (const event of allSecondaryEvents.sort(compareEventsChronologically)) {
    if (event.event_type !== 'SUBSTITUTION' || !event.match_id || event.minute === null) continue
    if (!subOnByMatchId.has(event.match_id)) {
      subOnByMatchId.set(event.match_id, { minute: event.minute, minute_extra: event.minute_extra })
    }
  }

  for (const event of allPrimaryEvents.sort(compareEventsChronologically)) {
    if (event.event_type !== 'SUBSTITUTION' || !event.match_id || event.minute === null) continue
    if (!subOffByMatchId.has(event.match_id)) {
      subOffByMatchId.set(event.match_id, { minute: event.minute, minute_extra: event.minute_extra })
    }
  }

  for (const matchId of uniqueMatchIds) {
    if (!result[matchId]) {
      result[matchId] = {
        icons: [],
        played_minutes: 0,
        is_bench: false,
      }
    }
  }

  for (const participation of participationsData) {
    const entry = result[participation.match_id]
    if (!entry) continue

    const rt = resultTypeByMatchId.get(participation.match_id) ?? null
    const hasExtraTime =
      rt === 'EXTRA_TIME' ||
      rt === 'EXTRA_TIME_AND_PENALTIES' ||
      rt === 'GOLDEN_GOAL'
    const matchRegularEnd = hasExtraTime ? 120 : 90

    const isStarter = participation.is_starting === true
    const subOn = isStarter ? null : (subOnByMatchId.get(participation.match_id) ?? null)

    if (!isStarter && !subOn) {
      entry.played_minutes = 0
      entry.is_bench = true
      continue
    }

    const subOff = subOffByMatchId.get(participation.match_id) ?? null

    const entryMin = isStarter ? 0 : subOn!.minute
    const exitMin = subOff ? subOff.minute : matchRegularEnd
    const exitExtra = subOff ? (subOff.minute_extra ?? 0) : 0

    const effectiveEntry = entryMin > 0 ? entryMin - 1 : entryMin
    const effectiveExitBase = subOff ? (exitExtra > 0 ? exitMin : exitMin - 1) : matchRegularEnd
    const effectiveExit = Math.min(Math.max(0, effectiveExitBase), matchRegularEnd)

    entry.played_minutes = Math.max(0, effectiveExit - effectiveEntry)
    entry.is_bench = false
  }

  return result
}

export async function getPublicPlayerYearStats(personId: string): Promise<Record<string, AdminPlayerYearStats>> {
  const cacheKey = await getPublicCacheKey('public-player-year-stats', personId, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => getAdminPlayerYearStats(personId, { publicOnly: true }),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-people', `public-person:${personId}`],
    }
  )()
}

export async function getAdminPlayerYearStats(personId: string, scope: MatchScope = {}): Promise<Record<string, AdminPlayerYearStats>> {
  const supabase = createServiceRoleClient()

  type ParticipationStatsRow = { match_id: string; is_starting: boolean | null }
  const participations = await fetchAllRows<ParticipationStatsRow>((from, to) =>
    supabase
      .from('tbl_Match_Participants')
      .select('match_id, is_starting')
      .eq('role', 'PLAYER')
      .eq('person_id', personId)
      .order('id', { ascending: true })
      .range(from, to)
  )

  if (!participations.length) return {}

  const matchIds = [...new Set(participations.map((p) => p.match_id as string))]
  const CHUNK_SIZE = 80

  const nonWalkoverMatchIds = new Set<string>()
  for (let i = 0; i < matchIds.length; i += CHUNK_SIZE) {
    const batch = matchIds.slice(i, i + CHUNK_SIZE)
    const { data: matchRows, error: matchRowsError } = await supabase
      .from('tbl_Matches')
      .select('id, result_type, editorial_status, match_status')
      .in('id', batch)

    if (matchRowsError) throw new Error(`tbl_Matches (year stats walkover filter): ${matchRowsError.message}`)
    for (const row of (matchRows ?? []) as Array<{ id: string; result_type: string | null; editorial_status: string | null; match_status: string | null }>) {
      if (row.result_type !== 'WALKOVER' && isInMatchScope(scope, row.editorial_status, row.match_status)) {
        nonWalkoverMatchIds.add(row.id)
      }
    }
  }

  const filteredParticipations = participations.filter((p) => nonWalkoverMatchIds.has(p.match_id as string))
  if (!filteredParticipations.length) return {}
  const filteredMatchIds = [...new Set(filteredParticipations.map((p) => p.match_id as string))]

  const matchYearById = new Map<string, string>()
  for (let i = 0; i < filteredMatchIds.length; i += CHUNK_SIZE) {
    const batch = filteredMatchIds.slice(i, i + CHUNK_SIZE)
    const { data: matches, error: matchesError } = await supabase
      .from('tbl_Matches')
      .select('id, match_date')
      .in('id', batch)
    if (matchesError) throw new Error(`tbl_Matches (year stats): ${matchesError.message}`)
    for (const match of matches ?? []) {
      matchYearById.set(match.id as string, (match.match_date as string).slice(0, 4))
    }
  }

  type EventMatchIdRow = { match_id: string }
  const subOnRows: EventMatchIdRow[] = []
  const subOffRows: EventMatchIdRow[] = []
  const goalsRows: EventMatchIdRow[] = []
  const assistsRows: EventMatchIdRow[] = []

  for (let i = 0; i < filteredMatchIds.length; i += CHUNK_SIZE) {
    const batch = filteredMatchIds.slice(i, i + CHUNK_SIZE)

    const [subOn, subOff, goals, assists] = await Promise.all([
      fetchAllRows<EventMatchIdRow>((from, to) =>
        supabase
          .from('tbl_Match_Events')
          .select('match_id')
          .eq('event_type', 'SUBSTITUTION')
          .eq('secondary_person_id', personId)
          .in('match_id', batch)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllRows<EventMatchIdRow>((from, to) =>
        supabase
          .from('tbl_Match_Events')
          .select('match_id')
          .eq('event_type', 'SUBSTITUTION')
          .eq('primary_person_id', personId)
          .in('match_id', batch)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllRows<EventMatchIdRow>((from, to) =>
        supabase
          .from('tbl_Match_Events')
          .select('match_id')
          .in('event_type', ['GOAL', 'PENALTY_GOAL'])
          .eq('primary_person_id', personId)
          .in('match_id', batch)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllRows<EventMatchIdRow>((from, to) =>
        supabase
          .from('tbl_Match_Events')
          .select('match_id')
          .in('event_type', ['GOAL', 'OWN_GOAL'])
          .eq('secondary_person_id', personId)
          .in('match_id', batch)
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ])

    subOnRows.push(...subOn)
    subOffRows.push(...subOff)
    goalsRows.push(...goals)
    assistsRows.push(...assists)
  }

  const subOnMatchIds = new Set(subOnRows.map((e) => e.match_id))

  const result: Record<string, AdminPlayerYearStats> = {}
  const ensureYear = (year: string): AdminPlayerYearStats => {
    if (!result[year]) {
      result[year] = {
        appearance_count: 0,
        starting_appearance_count: 0,
        sub_on_count: 0,
        sub_off_count: 0,
        bench_count: 0,
        goal_count: 0,
        assist_count: 0,
      }
    }
    return result[year]
  }

  for (const participation of filteredParticipations) {
    const matchId = participation.match_id as string
    const year = matchYearById.get(matchId)
    if (!year) continue

    const stats = ensureYear(year)
    if (participation.is_starting) {
      stats.appearance_count += 1
      stats.starting_appearance_count += 1
      continue
    }

    if (subOnMatchIds.has(matchId)) {
      stats.appearance_count += 1
      stats.sub_on_count += 1
    } else {
      stats.bench_count += 1
    }
  }

  for (const event of subOffRows) {
    const year = matchYearById.get(event.match_id as string)
    if (!year) continue
    ensureYear(year).sub_off_count += 1
  }

  for (const event of goalsRows) {
    const year = matchYearById.get(event.match_id as string)
    if (!year) continue
    ensureYear(year).goal_count += 1
  }

  for (const event of assistsRows) {
    const year = matchYearById.get(event.match_id as string)
    if (!year) continue
    ensureYear(year).assist_count += 1
  }

  return result
}

async function mapAdminMatches(
  supabase: ReturnType<typeof createServiceRoleClient>,
  matches: MatchListRow[]
): Promise<AdminMatch[]> {

  // 2. Competitions + teams (parallel)
  const competitionIds = [...new Set(matches.map((m) => m.competition_id))]
  const teamIds = [
    ...new Set([
      ...matches.map((m) => m.home_team_id),
      ...matches.map((m) => m.away_team_id),
    ]),
  ]

  const { data: competitions, error: compError } = await runSelectWithRetry<AdminCompetitionOption>(async () =>
    await supabase
      .from('tbl_Competitions')
      .select('id, name')
      .in('id', competitionIds)
  )

  if (compError) throw new Error(`tbl_Competitions: ${compError.message}`)

  let matchLevelIdByMatchId = new Map<string, string | null>()
  const { data: matchesWithLevel, error: matchesWithLevelError } = await runSelectWithRetry(async () =>
    await supabase
      .from('tbl_Matches')
      .select('id, match_level_id')
      .in('id', matches.map((match) => match.id))
  )

  if (matchesWithLevelError) {
    if (!isMissingSchemaObjectMessage(matchesWithLevelError.message, 'match_level_id')) {
      throw new Error(`tbl_Matches (match_level_id): ${matchesWithLevelError.message}`)
    }
  } else {
    matchLevelIdByMatchId = new Map(
      (matchesWithLevel ?? []).map((row) => [
        row.id as string,
        (row.match_level_id as string | null | undefined) ?? null,
      ])
    )
  }

  const matchLevelIds = [...new Set(
    [...matchLevelIdByMatchId.values()].filter((id): id is string => Boolean(id))
  )]

  let matchLevelNameById = new Map<string, string>()
  if (matchLevelIds.length > 0) {
    const { data: levels, error: levelsError } = await runSelectWithRetry<{ id: string; name: string }>(async () =>
      await supabase
        .from('tbl_Match_Levels')
        .select('id, name')
        .in('id', matchLevelIds)
    )

    if (levelsError) {
      if (!isMissingSchemaObjectMessage(levelsError.message, 'tbl_match_levels')) {
        throw new Error(`tbl_Match_Levels: ${levelsError.message}`)
      }
    } else {
      matchLevelNameById = new Map((levels ?? []).map((level) => [level.id as string, level.name as string]))
    }
  }

  const [teamNameMap, teamFifaMap] = await Promise.all([
    getTeamDisplayMap(teamIds),
    getTeamCountryFifaCodeMap(teamIds),
  ])

  // 3. Lookup maps
  const compMap = new Map(competitions?.map((c) => [c.id, c.name]) ?? [])

  function getFinalScore(match: MatchListRow): string | null {
    const walkoverScore = getWalkoverFinalScore(match)
    if (walkoverScore) return walkoverScore

    if (match.match_status !== 'FINISHED') return null
    return `${match.home_goals}:${match.away_goals}`
  }

  function getShootoutScore(match: MatchListRow): string | null {
    if (match.result_type !== 'PENALTIES' && match.result_type !== 'EXTRA_TIME_AND_PENALTIES') return null
    return `${match.home_shootout_goals}:${match.away_shootout_goals}`
  }

  // 4. Assemble
  return matches.map((m) => ({
    id: m.id,
    match_date: m.match_date,
    match_time: m.match_time ?? null,
    match_status: m.match_status,
    result_type: m.result_type,
    walkover_winner_team_id: m.walkover_winner_team_id,
    attendance: m.attendance ?? null,
    editorial_status: m.editorial_status,
    competition_name: compMap.get(m.competition_id) ?? '—',
    match_level_name: (() => {
      const levelId = matchLevelIdByMatchId.get(m.id)
      if (!levelId) return null
      return matchLevelNameById.get(levelId) ?? null
    })(),
    home_team_name: teamNameMap.get(m.home_team_id) ?? '—',
    away_team_name: teamNameMap.get(m.away_team_id) ?? '—',
    home_team_fifa_code: teamFifaMap.get(m.home_team_id) ?? null,
    away_team_fifa_code: teamFifaMap.get(m.away_team_id) ?? null,
    final_score: getFinalScore(m),
    shootout_score: getShootoutScore(m),
  }))
}

export async function getAdminMatchDetails(id: string): Promise<AdminMatchDetails | null> {
  const supabase = createServiceRoleClient()

  const { data: match, error: matchError } = await supabase
    .from('tbl_Matches')
    .select(
      'id, match_date, match_time, match_status, result_type, walkover_winner_team_id, attendance, editorial_status, competition_id, home_team_id, away_team_id, match_city_id, match_stadium_id'
    )
    .eq('id', id)
    .maybeSingle()

  if (matchError) throw new Error(`tbl_Matches: ${matchError.message}`)
  if (!match) return null

  const [{ data: competition, error: competitionError }, teamNameMap, teamFifaMap] = await Promise.all([
    supabase
      .from('tbl_Competitions')
      .select('id, name')
      .eq('id', match.competition_id)
      .maybeSingle(),
    getTeamDisplayMap([match.home_team_id, match.away_team_id]),
    getTeamCountryFifaCodeMap([match.home_team_id, match.away_team_id]),
  ])

  if (competitionError) throw new Error(`tbl_Competitions: ${competitionError.message}`)

  let matchLevelId: string | null = null
  let matchLevelName: string | null = null

  const { data: levelRow, error: levelRowError } = await supabase
    .from('tbl_Matches')
    .select('match_level_id')
    .eq('id', id)
    .maybeSingle()

  if (levelRowError) {
    if (!isMissingSchemaObjectMessage(levelRowError.message, 'match_level_id')) {
      throw new Error(`tbl_Matches (match_level_id): ${levelRowError.message}`)
    }
  } else {
    matchLevelId = (levelRow?.match_level_id as string | null | undefined) ?? null

    if (matchLevelId) {
      const { data: level, error: levelError } = await supabase
        .from('tbl_Match_Levels')
        .select('id, name')
        .eq('id', matchLevelId)
        .maybeSingle()

      if (levelError) {
        if (!isMissingSchemaObjectMessage(levelError.message, 'tbl_match_levels')) {
          throw new Error(`tbl_Match_Levels: ${levelError.message}`)
        }
      } else {
        matchLevelName = (level?.name as string | null | undefined) ?? null
      }
    }
  }

  return {
    id: match.id,
    match_date: match.match_date,
    match_time: match.match_time ?? null,
    match_status: match.match_status,
    result_type: match.result_type,
    walkover_winner_team_id: match.walkover_winner_team_id ?? null,
    attendance: (match as { attendance?: number | null }).attendance ?? null,
    editorial_status: match.editorial_status,
    competition_name: competition?.name ?? '—',
    match_level_name: matchLevelName,
    home_team_name: teamNameMap.get(match.home_team_id) ?? '—',
    away_team_name: teamNameMap.get(match.away_team_id) ?? '—',
    final_score: getWalkoverFinalScore({
      result_type: match.result_type,
      walkover_winner_team_id: match.walkover_winner_team_id ?? null,
      home_team_id: match.home_team_id,
      away_team_id: match.away_team_id,
    }),
    competition_id: match.competition_id,
    match_level_id: matchLevelId,
    home_team_id: match.home_team_id,
    away_team_id: match.away_team_id,
    home_team_fifa_code: teamFifaMap.get(match.home_team_id) ?? null,
    away_team_fifa_code: teamFifaMap.get(match.away_team_id) ?? null,
    match_city_id: match.match_city_id ?? null,
    match_stadium_id: match.match_stadium_id ?? null,
    shootout_score: null,
  }
}

export async function getPublicMatchDetails(id: string): Promise<AdminMatchDetails | null> {
  const cacheKey = await getPublicCacheKey('public-match-details', id, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => {
      const details = await getAdminMatchDetails(id)
      return details && isPublicMatch(details.editorial_status, details.match_status) ? details : null
    },
    cacheKey,
    {
      revalidate: 86400,
      tags: ['public-matches', `public-match:${id}`],
    }
  )()
}

export async function getPublicMatchParticipants(match: Pick<AdminMatchDetails, 'id' | 'match_date' | 'home_team_id' | 'away_team_id'>): Promise<{
  homeParticipants: AdminMatchParticipant[]
  awayParticipants: AdminMatchParticipant[]
  referees: AdminMatchParticipant[]
  people: AdminMatchParticipantPersonOption[]
}> {
  const cacheKey = await getPublicCacheKey('public-match-participants', match.id)
  return unstable_cache(
    async () => {
      const supabase = createServiceRoleClient()

  const { data: participants, error: participantsError } = await supabase
    .from('tbl_Match_Participants')
    .select('id, team_id, person_id, role, is_starting, squad_role, is_captain, is_substitute_coach, player_position, club_team_id')
    .eq('match_id', match.id)

  if (participantsError) throw new Error(`tbl_Match_Participants: ${participantsError.message}`)

  const participantRows = (participants ?? []) as MatchParticipantRow[]
  const personIds = [...new Set(participantRows.map((participant) => participant.person_id))]

  const { data: people, error: peopleError } = personIds.length
    ? await supabase
        .from('tbl_People')
        .select('id, first_name, last_name, nickname, birth_date')
        .in('id', personIds)
    : { data: [] as MatchParticipantPersonRow[], error: null }

  if (peopleError) throw new Error(`tbl_People: ${peopleError.message}`)

  const peopleRows = (people ?? []) as MatchParticipantPersonRow[]
  const peopleById = new Map(peopleRows.map((person) => [person.id, person]))

  const { data: periods, error: periodsError } = personIds.length
    ? await supabase
        .from('tbl_Person_Team_Periods')
        .select('person_id, club_team_id, valid_from, valid_to')
        .in('person_id', personIds)
    : { data: [] as PersonTeamPeriodRow[], error: null }

  const participantsWithCountryCodeIds = [...new Set(
    participantRows
      .filter((participant) => participant.role === 'REFEREE' || participant.role === 'COACH')
      .map((participant) => participant.person_id)
  )]

  const [personCountriesRes, birthCountriesRes] = participantsWithCountryCodeIds.length
    ? await Promise.all([
        supabase
          .from('tbl_Person_Countries')
          .select('person_id, country_id')
          .in('person_id', participantsWithCountryCodeIds)
          .order('country_id', { ascending: true }),
        supabase
          .from('tbl_People')
          .select('id, birth_country_id')
          .in('id', participantsWithCountryCodeIds),
      ])
    : [
        { data: [] as PersonCountryAssignmentRow[], error: null },
        { data: [] as PersonBirthCountryRow[], error: null },
      ]

  if (personCountriesRes.error) throw new Error(`tbl_Person_Countries: ${personCountriesRes.error.message}`)
  if (birthCountriesRes.error) throw new Error(`tbl_People (birth_country_id): ${birthCountriesRes.error.message}`)
  if (periodsError) throw new Error(`tbl_Person_Team_Periods: ${periodsError.message}`)

  const personCountryRows = (personCountriesRes.data ?? []) as PersonCountryAssignmentRow[]
  const participantsBirthCountryRows = (birthCountriesRes.data ?? []) as PersonBirthCountryRow[]
  const participantsCountryIds = [...new Set([
    ...personCountryRows.map((row) => row.country_id),
    ...participantsBirthCountryRows
      .map((row) => row.birth_country_id)
      .filter((countryId): countryId is string => Boolean(countryId)),
  ])]

  const { data: countries, error: countriesError } = participantsCountryIds.length
    ? await supabase
        .from('tbl_Countries')
        .select('id, fifa_code')
        .in('id', participantsCountryIds)
    : { data: [] as CountryCodeRow[], error: null }

  if (countriesError) throw new Error(`tbl_Countries: ${countriesError.message}`)

  const countryCodeMap = new Map(
    ((countries ?? []) as CountryCodeRow[])
      .filter((row): row is { id: string; fifa_code: string } => Boolean(row.fifa_code))
      .map((row) => [row.id, row.fifa_code])
  )

  const personCountryMap = new Map<string, string>()
  for (const row of personCountryRows) {
    if (personCountryMap.has(row.person_id)) continue
    const code = countryCodeMap.get(row.country_id)
    if (code) personCountryMap.set(row.person_id, code)
  }
  for (const row of participantsBirthCountryRows) {
    if (personCountryMap.has(row.id)) continue
    if (!row.birth_country_id) continue
    const code = countryCodeMap.get(row.birth_country_id)
    if (code) personCountryMap.set(row.id, code)
  }

  const periodsByPerson = new Map<string, PersonTeamPeriodRow[]>()
  for (const period of (periods ?? []) as PersonTeamPeriodRow[]) {
    const existing = periodsByPerson.get(period.person_id) ?? []
    existing.push(period)
    periodsByPerson.set(period.person_id, existing)
  }

  const derivedClubTeamIds = participantRows
    .filter((participant) => !participant.club_team_id && participant.role !== 'REFEREE')
    .map((participant) => getDerivedClubTeamId(periodsByPerson.get(participant.person_id) ?? [], match.match_date))
    .filter((teamId): teamId is string => Boolean(teamId))

  const allClubTeamIds = [...new Set([
    ...participantRows
      .map((participant) => participant.club_team_id)
      .filter((teamId): teamId is string => Boolean(teamId)),
    ...derivedClubTeamIds,
  ])]

  // Nazwy klubów z dnia meczu (dawne nazwy, migracja 071).
  const clubTeamNameMap = await getTeamDisplayMap(allClubTeamIds, match.match_date)

  const mappedParticipants = participantRows.map((participant) => {
    const person = peopleById.get(participant.person_id) ?? {
      id: participant.person_id,
      first_name: null,
      last_name: null,
      nickname: null,
      birth_date: null,
    }
    const derivedClubTeamId = !participant.club_team_id && participant.role !== 'REFEREE'
      ? getDerivedClubTeamId(periodsByPerson.get(participant.person_id) ?? [], match.match_date)
      : null

    return {
      id: participant.id,
      team_id: participant.team_id,
      person_id: participant.person_id,
      person_name: buildPersonDisplayName(person),
      has_nickname: Boolean(person.nickname?.trim()),
      birth_date: person.birth_date,
      role: participant.role,
      is_starting: participant.is_starting,
      squad_role: participant.squad_role,
      is_captain: participant.is_captain === true,
      is_substitute_coach: participant.is_substitute_coach === true,
      player_position: participant.player_position,
      club_team_id: participant.club_team_id,
      club_team_name: participant.club_team_id
        ? (clubTeamNameMap.get(participant.club_team_id) ?? '—')
        : null,
      derived_club_team_name: derivedClubTeamId
        ? (clubTeamNameMap.get(derivedClubTeamId) ?? '—')
        : null,
      country_code: participant.role === 'REFEREE' || participant.role === 'COACH'
        ? personCountryMap.get(participant.person_id) ?? undefined
        : undefined,
    } satisfies AdminMatchParticipant
  })

      return {
        homeParticipants: sortTeamParticipants(
          mappedParticipants.filter((participant) => participant.team_id === match.home_team_id)
        ),
        awayParticipants: sortTeamParticipants(
          mappedParticipants.filter((participant) => participant.team_id === match.away_team_id)
        ),
        referees: [...mappedParticipants]
          .filter((participant) => participant.role === 'REFEREE')
          .sort((a, b) => a.person_name.localeCompare(b.person_name, 'pl')),
        people: peopleRows
          .map((person) => ({
            id: person.id,
            label: buildPersonDisplayName(person),
            firstName: person.first_name ?? '',
            lastName: person.last_name ?? '',
            nickname: person.nickname ?? '',
          }))
          .sort((a, b) => a.label.localeCompare(b.label, 'pl')),
      }
    },
    cacheKey,
    {
      revalidate: 86400,
      tags: ['public-matches', `public-match:${match.id}`],
    }
  )()
}

export async function getPublicMatchEvents(matchId: string): Promise<AdminMatchEvent[]> {
  const cacheKey = await getPublicCacheKey('public-match-events', matchId)
  return unstable_cache(
    async () => getAdminMatchEvents(matchId),
    cacheKey,
    {
      revalidate: 86400,
      tags: ['public-matches', `public-match:${matchId}`],
    }
  )()
}

export async function getPublicPolandPlayerMiniStats(match: Pick<AdminMatchDetails, 'id' | 'match_date' | 'home_team_id' | 'away_team_id'>): Promise<Record<string, PublicPolandPlayerMiniStats>> {
  const cacheKey = await getPublicCacheKey('public-match-poland-mini-stats', match.id, PUBLIC_VISIBILITY_CACHE_PART)
  return unstable_cache(
    async () => {
      const supabase = createServiceRoleClient()

      const { data: polandByCode } = await supabase
        .from('tbl_Countries')
        .select('id')
        .eq('fifa_code', 'POL')
        .maybeSingle()

      const { data: polandByName } = polandByCode
        ? { data: null }
        : await supabase
            .from('tbl_Countries')
            .select('id')
            .ilike('name', 'Polska')
            .maybeSingle()

      const polandCountryId = (polandByCode?.id ?? polandByName?.id) as string | undefined
      if (!polandCountryId) return {}

      const { data: matchTeams, error: matchTeamsError } = await supabase
        .from('tbl_Teams')
        .select('id, country_id')
        .in('id', [match.home_team_id, match.away_team_id])

      if (matchTeamsError) throw new Error(`tbl_Teams (current match teams): ${matchTeamsError.message}`)

      const currentPolandTeamIds = new Set(
        ((matchTeams ?? []) as Array<{ id: string; country_id: string | null }>)
          .filter((row) => row.country_id === polandCountryId)
          .map((row) => row.id)
      )
      if (!currentPolandTeamIds.size) return {}

      const currentPolandTeamIdsArray = [...currentPolandTeamIds]
      const { data: currentPlayers, error: currentPlayersError } = await supabase
        .from('tbl_Match_Participants')
        .select('person_id')
        .eq('match_id', match.id)
        .eq('role', 'PLAYER')
        .in('team_id', currentPolandTeamIdsArray)

      if (currentPlayersError) throw new Error(`tbl_Match_Participants (current Poland players): ${currentPlayersError.message}`)

      const personIds = [...new Set(((currentPlayers ?? []) as Array<{ person_id: string }>).map((row) => row.person_id))]
      if (!personIds.length) return {}

      const { data: allPolandTeams, error: allPolandTeamsError } = await supabase
        .from('tbl_Teams')
        .select('id')
        .eq('country_id', polandCountryId)

      if (allPolandTeamsError) throw new Error(`tbl_Teams (all Poland teams): ${allPolandTeamsError.message}`)

      const allPolandTeamIds = ((allPolandTeams ?? []) as Array<{ id: string }>).map((row) => row.id)
      if (!allPolandTeamIds.length) return {}

      type PlayerParticipationHistoryRow = {
        id: string
        person_id: string
        match_id: string
        is_starting: boolean | null
      }
      const participations = await fetchAllRows<PlayerParticipationHistoryRow>((from, to) =>
        supabase
          .from('tbl_Match_Participants')
          .select('id, person_id, match_id, is_starting')
          .eq('role', 'PLAYER')
          .in('person_id', personIds)
          .in('team_id', allPolandTeamIds)
          .order('id', { ascending: true })
          .range(from, to)
      )
      const participationMatchIds = [...new Set(participations.map((row) => row.match_id))]

      const matchMetaById = new Map<string, { match_date: string; result_type: ResultType | null; is_public_stats: boolean }>()
      for (let i = 0; i < participationMatchIds.length; i += CHUNK_SIZE) {
        const batch = participationMatchIds.slice(i, i + CHUNK_SIZE)
        const { data: matches, error: matchesError } = await supabase
          .from('tbl_Matches')
          .select('id, match_date, result_type, editorial_status, match_status')
          .in('id', batch)

        if (matchesError) throw new Error(`tbl_Matches (Poland history): ${matchesError.message}`)

        for (const row of (matches ?? []) as Array<{ id: string; match_date: string; result_type: ResultType | null; editorial_status: string | null; match_status: string | null }>) {
          matchMetaById.set(row.id, {
            match_date: row.match_date,
            result_type: row.result_type,
            is_public_stats: isPublicStatsMatch(row.editorial_status, row.match_status),
          })
        }
      }

      const validPreviousMatchIds = new Set<string>()
      for (const [matchId, meta] of matchMetaById.entries()) {
        if (meta.result_type === 'WALKOVER') continue
        // Ukryte mecze (DRAFT / PARTIAL) nie liczą się do występów i goli przed meczem.
        if (!meta.is_public_stats) continue
        if (meta.match_date >= match.match_date) continue
        validPreviousMatchIds.add(matchId)
      }

      const subEnteredPairs = new Set<string>()
      for (let i = 0; i < participationMatchIds.length; i += CHUNK_SIZE) {
        const batch = participationMatchIds.slice(i, i + CHUNK_SIZE)
        const { data: subEvents, error: subEventsError } = await supabase
          .from('tbl_Match_Events')
          .select('match_id, secondary_person_id')
          .eq('event_type', 'SUBSTITUTION')
          .in('match_id', batch)
          .in('secondary_person_id', personIds)

        if (subEventsError) throw new Error(`tbl_Match_Events (Poland sub-ons history): ${subEventsError.message}`)

        for (const event of (subEvents ?? []) as Array<{ match_id: string; secondary_person_id: string | null }>) {
          if (!event.secondary_person_id) continue
          subEnteredPairs.add(`${event.secondary_person_id}:${event.match_id}`)
        }
      }

      const capsBeforeByPerson = new Map<string, number>()
      const uniquePairs = new Set<string>()
      for (const row of participations) {
        if (!validPreviousMatchIds.has(row.match_id)) continue
        const didPlay = Boolean(row.is_starting) || subEnteredPairs.has(`${row.person_id}:${row.match_id}`)
        if (!didPlay) continue
        const pairKey = `${row.person_id}:${row.match_id}`
        if (uniquePairs.has(pairKey)) continue
        uniquePairs.add(pairKey)
        capsBeforeByPerson.set(row.person_id, (capsBeforeByPerson.get(row.person_id) ?? 0) + 1)
      }

      const { data: goalEvents, error: goalEventsError } = await supabase
        .from('tbl_Match_Events')
        .select('match_id, primary_person_id, team_id')
        .in('event_type', ['GOAL', 'PENALTY_GOAL'])
        .in('primary_person_id', personIds)
        .in('team_id', allPolandTeamIds)

      if (goalEventsError) throw new Error(`tbl_Match_Events (Poland goals history): ${goalEventsError.message}`)

      const goalsBeforeByPerson = new Map<string, number>()
      for (const event of (goalEvents ?? []) as Array<{ match_id: string; primary_person_id: string | null; team_id: string | null }>) {
        if (!event.primary_person_id) continue
        if (!validPreviousMatchIds.has(event.match_id)) continue
        goalsBeforeByPerson.set(event.primary_person_id, (goalsBeforeByPerson.get(event.primary_person_id) ?? 0) + 1)
      }

      const { data: currentGoals, error: currentGoalsError } = await supabase
        .from('tbl_Match_Events')
        .select('primary_person_id')
        .eq('match_id', match.id)
        .in('event_type', ['GOAL', 'PENALTY_GOAL'])
        .in('team_id', currentPolandTeamIdsArray)

      if (currentGoalsError) throw new Error(`tbl_Match_Events (current Poland goals): ${currentGoalsError.message}`)

      const currentScorers = new Set(
        ((currentGoals ?? []) as Array<{ primary_person_id: string | null }>)
          .map((row) => row.primary_person_id)
          .filter((personId): personId is string => Boolean(personId))
      )

      const result: Record<string, PublicPolandPlayerMiniStats> = {}
      for (const personId of personIds) {
        const capsBeforeMatch = capsBeforeByPerson.get(personId) ?? 0
        const goalsBeforeMatch = goalsBeforeByPerson.get(personId) ?? 0
        result[personId] = {
          capsBeforeMatch,
          goalsBeforeMatch,
          isDebut: capsBeforeMatch === 0,
          isFirstGoal: goalsBeforeMatch === 0 && currentScorers.has(personId),
        }
      }

      return result
    },
    cacheKey,
    {
      // Zestaw statystyk „per zawodnik przed meczem" — zmienia się gdy zmienia się
      // dowolny mecz (kalibracja capów/goli). Bezpieczniej invalidować po tagu
      // meczów niż osób, bo dotyka setek osób jednocześnie.
      revalidate: 86400,
      tags: ['public-matches', `public-match:${match.id}`],
    }
  )()
}

export async function getAdminMatchParticipants(match: Pick<AdminMatchDetails, 'id' | 'match_date' | 'home_team_id' | 'away_team_id'>): Promise<{
  homeParticipants: AdminMatchParticipant[]
  awayParticipants: AdminMatchParticipant[]
  referees: AdminMatchParticipant[]
  people: AdminMatchParticipantPersonOption[]
}> {
  const supabase = createServiceRoleClient()

  const { data: participants, error: participantsError } = await supabase
    .from('tbl_Match_Participants')
    .select('id, team_id, person_id, role, is_starting, squad_role, is_captain, is_substitute_coach, player_position, club_team_id')
    .eq('match_id', match.id)

  if (participantsError) throw new Error(`tbl_Match_Participants: ${participantsError.message}`)

  const participantRows = (participants ?? []) as MatchParticipantRow[]
  // Only load people who are ALREADY in this match — full search uses /api/admin/people/search
  const personIds = [...new Set(participantRows.map((participant) => participant.person_id))]

  const { data: people, error: peopleError } = personIds.length
    ? await supabase
        .from('tbl_People')
        .select('id, first_name, last_name, nickname, birth_date')
        .in('id', personIds)
    : { data: [] as MatchParticipantPersonRow[], error: null }

  if (peopleError) throw new Error(`tbl_People: ${peopleError.message}`)

  const peopleRows = (people ?? []) as MatchParticipantPersonRow[]
  const refereePersonIds = [...new Set(
    participantRows
      .filter((participant) => participant.role === 'REFEREE')
      .map((participant) => participant.person_id)
  )]
  const coachPersonIds = [...new Set(
    participantRows
      .filter((participant) => participant.role === 'COACH')
      .map((participant) => participant.person_id)
  )]
  const participantsWithCountryCodeIds = [...new Set([...refereePersonIds, ...coachPersonIds])]

  const { data: periods, error: periodsError } = personIds.length
    ? await supabase
        .from('tbl_Person_Team_Periods')
        .select('person_id, club_team_id, valid_from, valid_to')
        .in('person_id', personIds)
    : { data: [] as PersonTeamPeriodRow[], error: null }

  const [
    { data: personCountries, error: personCountriesError },
    { data: participantsBirthCountries, error: participantsBirthCountriesError },
  ] = participantsWithCountryCodeIds.length
    ? await Promise.all([
        refereePersonIds.length
          ? supabase
              .from('tbl_Person_Countries')
              .select('person_id, country_id')
              .in('person_id', refereePersonIds)
              .order('country_id', { ascending: true })
          : Promise.resolve({ data: [] as PersonCountryAssignmentRow[], error: null }),
        supabase
          .from('tbl_People')
          .select('id, birth_country_id')
          .in('id', participantsWithCountryCodeIds),
      ])
    : [
        { data: [] as PersonCountryAssignmentRow[], error: null },
        { data: [] as PersonBirthCountryRow[], error: null },
      ]

  const personCountryRows = (personCountries ?? []) as PersonCountryAssignmentRow[]
  const participantsBirthCountryRows = (participantsBirthCountries ?? []) as PersonBirthCountryRow[]
  const participantsCountryIds = [...new Set([
    ...personCountryRows.map((row) => row.country_id),
    ...participantsBirthCountryRows
      .map((row) => row.birth_country_id)
      .filter((countryId): countryId is string => Boolean(countryId)),
  ])]

  const { data: countries, error: countriesError } = participantsCountryIds.length
    ? await supabase
        .from('tbl_Countries')
        .select('id, fifa_code')
        .in('id', participantsCountryIds)
    : { data: [] as CountryCodeRow[], error: null }

  if (periodsError) throw new Error(`tbl_Person_Team_Periods: ${periodsError.message}`)
  if (personCountriesError) throw new Error(`tbl_Person_Countries: ${personCountriesError.message}`)
  if (participantsBirthCountriesError) throw new Error(`tbl_People (birth_country_id): ${participantsBirthCountriesError.message}`)
  if (countriesError) throw new Error(`tbl_Countries: ${countriesError.message}`)

  const periodsByPerson = new Map<string, PersonTeamPeriodRow[]>()
  for (const period of (periods ?? []) as PersonTeamPeriodRow[]) {
    const existing = periodsByPerson.get(period.person_id) ?? []
    existing.push(period)
    periodsByPerson.set(period.person_id, existing)
  }

  const countryCodeMap = new Map(
    ((countries ?? []) as CountryCodeRow[])
      .filter((row): row is { id: string; fifa_code: string } => Boolean(row.fifa_code))
      .map((row) => [row.id, row.fifa_code])
  )

  const personCountryMap = new Map<string, string>()
  for (const row of personCountryRows) {
    if (personCountryMap.has(row.person_id)) continue
    const code = countryCodeMap.get(row.country_id)
    if (code) personCountryMap.set(row.person_id, code)
  }
  for (const row of participantsBirthCountryRows) {
    if (personCountryMap.has(row.id)) continue
    if (!row.birth_country_id) continue
    const code = countryCodeMap.get(row.birth_country_id)
    if (code) personCountryMap.set(row.id, code)
  }

  const personNameMap = new Map(peopleRows.map((person) => [person.id, buildPersonDisplayName(person)]))
  const derivedClubTeamIds = participantRows
    .filter((participant) => !participant.club_team_id && participant.role !== 'REFEREE')
    .map((participant) => getDerivedClubTeamId(periodsByPerson.get(participant.person_id) ?? [], match.match_date))
    .filter((teamId): teamId is string => Boolean(teamId))
  const allClubTeamIds = [...new Set([
    ...participantRows
      .map((participant) => participant.club_team_id)
      .filter((teamId): teamId is string => Boolean(teamId)),
    ...derivedClubTeamIds,
  ])]
  const clubTeamNameMap = await getTeamDisplayMap(allClubTeamIds)

  const mappedParticipants = participantRows.map((participant) => {
    const derivedClubTeamId = !participant.club_team_id && participant.role !== 'REFEREE'
      ? getDerivedClubTeamId(periodsByPerson.get(participant.person_id) ?? [], match.match_date)
      : null

    return {
      id: participant.id,
      team_id: participant.team_id,
      person_id: participant.person_id,
      person_name: personNameMap.get(participant.person_id) ?? '—',
      has_nickname: Boolean(peopleRows.find((person) => person.id === participant.person_id)?.nickname?.trim()),
      birth_date: peopleRows.find((person) => person.id === participant.person_id)?.birth_date ?? null,
      role: participant.role,
      is_starting: participant.is_starting,
      squad_role: participant.squad_role,
      is_captain: participant.is_captain === true,
      is_substitute_coach: participant.is_substitute_coach === true,
      player_position: participant.player_position,
      club_team_id: participant.club_team_id,
      club_team_name: participant.club_team_id
        ? (clubTeamNameMap.get(participant.club_team_id) ?? '—')
        : null,
      derived_club_team_name: derivedClubTeamId
        ? (clubTeamNameMap.get(derivedClubTeamId) ?? '—')
        : null,
      country_code: participant.role === 'REFEREE' || participant.role === 'COACH'
        ? personCountryMap.get(participant.person_id) ?? undefined
        : undefined,
    } satisfies AdminMatchParticipant
  })

  return {
    homeParticipants: sortTeamParticipants(
      mappedParticipants.filter((participant) => participant.team_id === match.home_team_id)
    ),
    awayParticipants: sortTeamParticipants(
      mappedParticipants.filter((participant) => participant.team_id === match.away_team_id)
    ),
    referees: [...mappedParticipants]
      .filter((participant) => participant.role === 'REFEREE')
      .sort((a, b) => a.person_name.localeCompare(b.person_name, 'pl')),
    people: peopleRows
      .map((person) => ({ 
        id: person.id, 
        label: buildPersonDisplayName(person),
        firstName: person.first_name ?? '',
        lastName: person.last_name ?? '',
        nickname: person.nickname ?? '',
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pl')),
  }
}

export async function getAdminMatchCreateOptions(): Promise<{
  competitions: AdminCompetitionOption[]
  matchLevels: AdminMatchLevelOption[]
  teams: AdminTeamOption[]
  cities: AdminCityOption[]
  stadiums: AdminStadiumOption[]
}> {
  const supabase = createServiceRoleClient()

  const [
    { data: competitions, error: competitionsError },
    cities,
    stadiums,
  ] = await Promise.all([
    runSelectWithRetry<AdminCompetitionOption>(async () =>
      await supabase
        .from('tbl_Competitions')
        .select('id, name')
        .order('name', { ascending: true })
    ),
    // tbl_Cities może mieć >1000 rekordów — PostgREST tnie do 1000 bez .range().
    fetchAllRows<{ id: string; city_name: string; current_country_id: string | null }>((from, to) =>
      supabase
        .from('tbl_Cities')
        .select('id, city_name, current_country_id')
        .order('city_name', { ascending: true, nullsFirst: false })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    // tbl_Stadiums także może urosła po latach — paginujemy zachowawczo.
    fetchAllRows<{ id: string; name: string; stadium_city_id: string | null }>((from, to) =>
      supabase
        .from('tbl_Stadiums')
        .select('id, name, stadium_city_id')
        .order('name', { ascending: true, nullsFirst: false })
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ])

  if (competitionsError) throw new Error(`tbl_Competitions: ${competitionsError.message}`)

  let matchLevels: AdminMatchLevelOption[] = []

  const { data: levels, error: levelsError } = await supabase
    .from('tbl_Match_Levels')
    .select('id, name')
    .order('name', { ascending: true })

  if (levelsError) {
    if (!isMissingSchemaObjectMessage(levelsError.message, 'tbl_match_levels')) {
      throw new Error(`tbl_Match_Levels: ${levelsError.message}`)
    }
  } else {
    matchLevels = levels ?? []
  }

  const cityNameMap = new Map(cities.map((city) => [city.id, city.city_name]))

  // Dociągnij fifa_code dla aktualnych krajów miast — sufiks "(FIFA)" w etykietach
  // dropdownów admina (formularze meczu / stadionu / klubu). Miasta bez current_country_id
  // pomijamy: nie ma dla nich fifa_code.
  const cityCountryIds = [
    ...new Set(cities.map((city) => city.current_country_id).filter((v): v is string => Boolean(v))),
  ]
  let cityCountryFifaMap = new Map<string, string | null>()
  if (cityCountryIds.length) {
    const { data: cityCountries, error: cityCountriesError } = await supabase
      .from('tbl_Countries')
      .select('id, fifa_code')
      .in('id', cityCountryIds)
    if (cityCountriesError) throw new Error(`tbl_Countries: ${cityCountriesError.message}`)
    cityCountryFifaMap = new Map(
      (cityCountries ?? []).map((country) => [country.id, country.fifa_code ?? null])
    )
  }

  return {
    competitions: competitions ?? [],
    matchLevels,
    // Teams are no longer loaded here — use /api/admin/teams/search for async lookup
    teams: [],
    cities: cities.map((city) => ({
      id: city.id,
      name: city.city_name,
      current_country_fifa_code: city.current_country_id
        ? (cityCountryFifaMap.get(city.current_country_id) ?? null)
        : null,
    })),
    stadiums: stadiums.map((stadium) => ({
      id: stadium.id,
      label: `${stadium.name}${stadium.stadium_city_id ? ` (${cityNameMap.get(stadium.stadium_city_id) ?? ''})` : ''}`,
      stadium_city_id: stadium.stadium_city_id ?? null,
    })),
  }
}

export async function getAdminMatchEvents(matchId: string): Promise<AdminMatchEvent[]> {
  const supabase = createServiceRoleClient()

  const { data: events, error } = await supabase
    .from('tbl_Match_Events')
    .select('id, team_id, event_type, minute, minute_extra, primary_person_id, secondary_person_id, notes, event_order')
    .eq('match_id', matchId)
    .order('minute', { ascending: true, nullsFirst: true })
    .order('minute_extra', { ascending: true, nullsFirst: true })
    .order('event_order', { ascending: true, nullsFirst: true })
    .order('id', { ascending: true })

  if (error) throw new Error(`tbl_Match_Events: ${error.message}`)

  return ((events ?? []) as MatchEventRow[]).map((row) => ({
    id: row.id,
    team_id: row.team_id,
    event_type: row.event_type,
    minute: row.minute,
    minute_extra: row.minute_extra,
    primary_person_id: row.primary_person_id,
    secondary_person_id: row.secondary_person_id,
    notes: row.notes,
    event_order: row.event_order,
  }))
}

// matchDate: etykiety z nazwą klubu z dnia meczu („CWKS Warszawa · dziś Legia Warszawa”); bez daty — obecne nazwy.
// Wyszukiwanie zawsze po wszystkich nazwach klubu.
export async function getAdminClubTeamOptions(matchDate: string | null = null): Promise<AdminTeamOption[]> {
  const supabase = createServiceRoleClient()

  type ClubTeamRow = {
    id: string
    club_id: string | null
    tbl_Clubs: { name: string; club_city_id: string | null } | { name: string; club_city_id: string | null }[] | null
  }
  const clubTeams = await fetchAllRows<ClubTeamRow>((from, to) => supabase
    .from('tbl_Teams')
    .select('id, club_id, tbl_Clubs(name, club_city_id)')
    .not('club_id', 'is', null)
    .order('id', { ascending: true })
    .range(from, to))

  const namePeriodsByClub = new Map<string, ClubNamePeriod[]>()
  try {
    const periods = await fetchAllRows<ClubNamePeriod & { club_id: string }>((from, to) => supabase
      .from('tbl_Club_Name_Periods')
      .select('club_id, name, valid_from, valid_to')
      .order('club_id', { ascending: true })
      .order('valid_to', { ascending: true })
      .range(from, to))
    for (const period of periods) {
      namePeriodsByClub.set(period.club_id, [...(namePeriodsByClub.get(period.club_id) ?? []), period])
    }
  } catch (error) {
    // Bez migracji 071 lista działa jak dotąd (obecne nazwy).
    if (!(error instanceof Error) || !isMissingSchemaObjectMessage(error.message, 'tbl_club_name_periods')) throw error
  }

  const clubsByTeamId = new Map(clubTeams.map((team) => {
    const club = Array.isArray(team.tbl_Clubs) ? team.tbl_Clubs[0] : team.tbl_Clubs
    return [team.id, club ?? null] as const
  }))
  const cityIds = [...new Set([...clubsByTeamId.values()]
    .map((club) => club?.club_city_id)
    .filter((id): id is string => Boolean(id)))]

  type ClubCityRow = { id: string; city_name: string; current_country_id: string | null }
  const cities: ClubCityRow[] = []
  for (let index = 0; index < cityIds.length; index += CHUNK_SIZE) {
    const cityIdChunk = cityIds.slice(index, index + CHUNK_SIZE)
    const rows = await fetchAllRows<ClubCityRow>((from, to) => supabase
        .from('tbl_Cities')
        .select('id, city_name, current_country_id')
        .in('id', cityIdChunk)
        .order('id', { ascending: true })
        .range(from, to))
    cities.push(...rows)
  }
  const cityById = new Map(cities.map((city) => [city.id, city]))
  const countryIds = [...new Set(cities
    .map((city) => city.current_country_id)
    .filter((id): id is string => Boolean(id)))]
  const countries: Array<{ id: string; fifa_code: string | null }> = []
  for (let index = 0; index < countryIds.length; index += CHUNK_SIZE) {
    const countryIdChunk = countryIds.slice(index, index + CHUNK_SIZE)
    const rows = await fetchAllRows<{ id: string; fifa_code: string | null }>((from, to) => supabase
        .from('tbl_Countries')
        .select('id, fifa_code')
        .in('id', countryIdChunk)
        .order('id', { ascending: true })
        .range(from, to))
    countries.push(...rows)
  }
  const fifaCodeByCountryId = new Map(countries.map((country) => [country.id, country.fifa_code]))

  return clubTeams
    .map((team) => {
      const club = clubsByTeamId.get(team.id)
      const city = club?.club_city_id ? cityById.get(club.club_city_id) : null
      const fifaCode = city?.current_country_id
        ? fifaCodeByCountryId.get(city.current_country_id)
        : null
      const names = club ? clubOptionNames(club.name, namePeriodsByClub.get(team.club_id ?? '') ?? [], matchDate) : null
      const label = formatClubWithLocation(names?.name ?? club?.name, city?.city_name, fifaCode)
      return {
        id: team.id,
        label: names?.todaySuffix ? `${label} · ${names.todaySuffix}` : label,
        searchText: names?.searchText,
        hint: names?.hint ?? null,
      }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'pl'))
}

export async function getLatestPlayerClubTeamByPersonIds(
  personIds: string[],
  options?: { excludeMatchId?: string; targetMatchDate?: string }
): Promise<Record<string, string | null>> {
  const supabase = createServiceRoleClient()

  if (!personIds.length) {
    return {}
  }

  const CHUNK_SIZE = 80
  const chunks: string[][] = []
  for (let i = 0; i < personIds.length; i += CHUNK_SIZE) {
    chunks.push(personIds.slice(i, i + CHUNK_SIZE))
  }

  const allRows: PlayerClubSuggestionRow[] = []
  for (const chunk of chunks) {
    let q = supabase
      .from('tbl_Match_Participants')
      .select('person_id, club_team_id, match_id')
      .eq('role', 'PLAYER')
      .in('person_id', chunk)
    if (options?.excludeMatchId) {
      q = q.neq('match_id', options.excludeMatchId)
    }
    const { data, error } = await q
    if (error) throw new Error(`tbl_Match_Participants: ${error.message}`)
    allRows.push(...((data ?? []) as PlayerClubSuggestionRow[]))
  }

  const rows = allRows
  if (!rows.length) {
    return {}
  }

  const matchIds = [...new Set(rows.map((row) => row.match_id))]
  const allMatches: MatchDateRow[] = []
  for (let i = 0; i < matchIds.length; i += CHUNK_SIZE) {
    const { data, error } = await supabase
      .from('tbl_Matches')
      .select('id, match_date')
      .in('id', matchIds.slice(i, i + CHUNK_SIZE))
    if (error) throw new Error(`tbl_Matches: ${error.message}`)
    allMatches.push(...((data ?? []) as MatchDateRow[]))
  }

  const matchDateMap = new Map(allMatches.map((match: MatchDateRow) => [match.id, match.match_date]))

  const calculateDateDistance = (dateStr: string, targetDate: string | undefined): number => {
    if (!targetDate) return 0
    const dateDiff = new Date(dateStr).getTime() - new Date(targetDate).getTime()
    return Math.abs(dateDiff)
  }

  const bestByPerson = new Map<string, { clubTeamId: string | null; matchDate: string; matchId: string; distance: number }>()
  for (const row of rows) {
    const matchDate = matchDateMap.get(row.match_id)
    if (!matchDate) continue

    const distance = calculateDateDistance(matchDate, options?.targetMatchDate)
    const current = bestByPerson.get(row.person_id)
    if (!current) {
      bestByPerson.set(row.person_id, {
        clubTeamId: row.club_team_id,
        matchDate,
        matchId: row.match_id,
        distance,
      })
      continue
    }

    const isCloser = distance < current.distance
      || (distance === current.distance && row.match_id > current.matchId)

    if (isCloser) {
      bestByPerson.set(row.person_id, {
        clubTeamId: row.club_team_id,
        matchDate,
        matchId: row.match_id,
        distance,
      })
    }
  }

  return Object.fromEntries(
    [...bestByPerson.entries()].map(([personId, value]) => [personId, value.clubTeamId])
  )
}

export async function getLatestPlayerPositionByPersonIds(
  personIds: string[],
  options?: { excludeMatchId?: string }
): Promise<Record<string, PlayerPosition | null>> {
  const supabase = createServiceRoleClient()

  if (!personIds.length) {
    return {}
  }

  const CHUNK_SIZE = 80
  const allRows: PlayerClubSuggestionRow[] = []
  for (let i = 0; i < personIds.length; i += CHUNK_SIZE) {
    let q = supabase
      .from('tbl_Match_Participants')
      .select('person_id, player_position, match_id')
      .eq('role', 'PLAYER')
      .in('person_id', personIds.slice(i, i + CHUNK_SIZE))
    if (options?.excludeMatchId) {
      q = q.neq('match_id', options.excludeMatchId)
    }
    const { data, error } = await q
    if (error) throw new Error(`tbl_Match_Participants: ${error.message}`)
    allRows.push(...((data ?? []) as PlayerClubSuggestionRow[]))
  }

  const rows = allRows
  if (!rows.length) {
    return {}
  }

  const matchIds = [...new Set(rows.map((row) => row.match_id))]
  const allMatches: MatchDateRow[] = []
  for (let i = 0; i < matchIds.length; i += CHUNK_SIZE) {
    const { data, error } = await supabase
      .from('tbl_Matches')
      .select('id, match_date')
      .in('id', matchIds.slice(i, i + CHUNK_SIZE))
    if (error) throw new Error(`tbl_Matches: ${error.message}`)
    allMatches.push(...((data ?? []) as MatchDateRow[]))
  }

  const matchDateMap = new Map(allMatches.map((match: MatchDateRow) => [match.id, match.match_date]))

  const bestByPerson = new Map<string, { playerPosition: PlayerPosition | null; matchDate: string; matchId: string }>()
  for (const row of rows) {
    const matchDate = matchDateMap.get(row.match_id)
    if (!matchDate) continue

    const current = bestByPerson.get(row.person_id)
    if (!current) {
      bestByPerson.set(row.person_id, {
        playerPosition: row.player_position,
        matchDate,
        matchId: row.match_id,
      })
      continue
    }

    const isNewer = matchDate > current.matchDate
      || (matchDate === current.matchDate && row.match_id > current.matchId)

    if (isNewer) {
      bestByPerson.set(row.person_id, {
        playerPosition: row.player_position,
        matchDate,
        matchId: row.match_id,
      })
    }
  }

  return Object.fromEntries(
    [...bestByPerson.entries()].map(([personId, value]) => [personId, value.playerPosition])
  )
}

/**
 * For a single person: returns position and club from the match closest to targetMatchDate.
 * Used for on-select auto-fill in squad editor.
 */
export async function getPlayerSuggestionsNearDate(
  personId: string,
  targetMatchDate: string,
  options?: { excludeMatchId?: string }
): Promise<{ position: PlayerPosition | null; clubTeamId: string | null }> {
  const supabase = createServiceRoleClient()

  let q = supabase
    .from('tbl_Match_Participants')
    .select('club_team_id, player_position, match_id')
    .eq('role', 'PLAYER')
    .eq('person_id', personId)

  if (options?.excludeMatchId) {
    q = q.neq('match_id', options.excludeMatchId)
  }

  const { data, error } = await q
  if (error) throw new Error(`tbl_Match_Participants: ${error.message}`)

  const rows = (data ?? []) as Array<{ club_team_id: string | null; player_position: string | null; match_id: string }>
  if (!rows.length) {
    return { position: null, clubTeamId: null }
  }

  const matchIds = [...new Set(rows.map((r) => r.match_id))]
  const { data: matchData, error: matchError } = await supabase
    .from('tbl_Matches')
    .select('id, match_date')
    .in('id', matchIds)
  if (matchError) throw new Error(`tbl_Matches: ${matchError.message}`)

  const matchDateMap = new Map((matchData ?? []).map((m) => [m.id as string, m.match_date as string]))
  const targetTime = new Date(targetMatchDate).getTime()

  let best: { position: PlayerPosition | null; clubTeamId: string | null; distance: number; matchId: string } | null = null

  for (const row of rows) {
    const matchDate = matchDateMap.get(row.match_id)
    if (!matchDate) continue
    const distance = Math.abs(new Date(matchDate).getTime() - targetTime)

    if (!best || distance < best.distance || (distance === best.distance && row.match_id > best.matchId)) {
      best = {
        position: row.player_position as PlayerPosition | null,
        clubTeamId: row.club_team_id,
        distance,
        matchId: row.match_id,
      }
    }
  }

  return {
    position: best?.position ?? null,
    clubTeamId: best?.clubTeamId ?? null,
  }
}
