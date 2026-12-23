'use server'

import { requireAdminAccess } from '@/lib/auth/admin'
import { getAdminMatchDetails } from '@/lib/db/matches'
import { fetchAllRows } from '@/lib/db/pagination'
import { getAllStadiumNamePeriods } from '@/lib/db/stadiums'
import { createServiceRoleClient } from '@/lib/supabase/server'
import {
  buildImportPreview,
  indexPeople,
  matchPerson,
  type DbClubAppearance,
  type DbPerson,
  type ImportDb,
  type ImportPreview,
  type WikidataRef,
} from '@/lib/matchImport/match'
import { parseKadraImport, type ImportIssue } from '@/lib/matchImport/parse'
import { fetchWikidataInfo, resolveWikidataIds } from '@/lib/wikidata/clubs'

export type AnalyzeImportResult =
  | { ok: true; preview: ImportPreview }
  | { ok: false; errors: ImportIssue[]; warnings: ImportIssue[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_TEXT = 200_000
const fail = (message: string): AnalyzeImportResult => ({ ok: false, errors: [{ line: null, message }], warnings: [] })

/**
 * Import meczu z pliku (etap 2a, 2026-12-03): czyta plik „KADRA-IMPORT 1” i dopasowuje go do bazy —
 * TYLKO ODCZYT, nic nie zapisuje. Ładuje proste listy (osoby ~6 tys., miasta ~3 tys., kluby ~1,2 tys.,
 * stadiony, drużyny klubowe) stronicowanym SELECT-em i występy dopasowanych zawodników (porównanie
 * klubu z poprzednim i następnym meczem). Logika dopasowania: `lib/matchImport/match.ts`.
 * Linki klubów z pliku → identyfikatory Wikidata (publiczne API Wikipedii i Wikidata, 2026-12-04): pewne dopasowanie
 * klubu niezależnie od nazwy; błąd sieci = dopasowanie tylko po nazwie z ostrzeżeniem.
 */
export async function analyzeMatchImport(matchId: string, text: string): Promise<AnalyzeImportResult> {
  await requireAdminAccess()
  if (!UUID.test(matchId)) return fail('Nieprawidłowy identyfikator meczu.')
  if (text.length > MAX_TEXT) return fail('Plik jest za duży (ponad 200 tys. znaków).')

  const parsed = parseKadraImport(text)
  if (!parsed.data) return { ok: false, errors: parsed.errors, warnings: parsed.warnings }

  const match = await getAdminMatchDetails(matchId)
  if (!match) return fail('Nie znaleziono meczu.')

  // Linki klubów z pliku → identyfikatory Wikidata (Wikipedia, równolegle z odczytem bazy; błąd sieci = null).
  const clubLinks = parsed.data.clubs.map((c) => c.link).filter((link): link is string => Boolean(link))
  const wikidataIdsPromise = clubLinks.length ? resolveWikidataIds(clubLinks).catch(() => null) : Promise.resolve(new Map<string, string>())

  const supabase = createServiceRoleClient()
  type PersonRow = { id: string; first_name: string | null; last_name: string | null; nickname: string | null; birth_date: string | null; birth_city_id: string | null }
  type IdName = { id: string; name: string | null }

  const [peopleRows, personCountries, countries, cityRows, clubRows, clubNames, stadiumRows, stadiumPeriods, teamRows, matchRows, participantsCount, eventsCount] =
    await Promise.all([
      fetchAllRows<PersonRow>((from, to) =>
        supabase.from('tbl_People').select('id, first_name, last_name, nickname, birth_date, birth_city_id').order('id').range(from, to)
      ),
      fetchAllRows<{ person_id: string; country_id: string }>((from, to) =>
        supabase.from('tbl_Person_Countries').select('person_id, country_id').order('person_id').order('country_id').range(from, to)
      ),
      fetchAllRows<{ id: string; name: string | null; fifa_code: string | null }>((from, to) =>
        supabase.from('tbl_Countries').select('id, name, fifa_code').order('id').range(from, to)
      ),
      fetchAllRows<{ id: string; city_name: string | null; current_country_id: string | null }>((from, to) =>
        supabase.from('tbl_Cities').select('id, city_name, current_country_id').order('id').range(from, to)
      ),
      fetchAllRows<{ id: string; name: string | null; club_city_id: string | null; wikidata_id: string | null }>((from, to) =>
        supabase.from('tbl_Clubs').select('id, name, club_city_id, wikidata_id').order('id').range(from, to)
      ),
      fetchAllRows<{ club_id: string; name: string }>((from, to) =>
        supabase.from('tbl_Club_Name_Periods').select('club_id, name').order('id').range(from, to)
      ),
      fetchAllRows<IdName & { stadium_city_id: string | null }>((from, to) =>
        supabase.from('tbl_Stadiums').select('id, name, stadium_city_id').order('id').range(from, to)
      ),
      getAllStadiumNamePeriods(),
      fetchAllRows<{ id: string; club_id: string | null }>((from, to) =>
        supabase.from('tbl_Teams').select('id, club_id').not('club_id', 'is', null).order('id').range(from, to)
      ),
      fetchAllRows<{ id: string; match_date: string }>((from, to) =>
        supabase.from('tbl_Matches').select('id, match_date').order('id').range(from, to)
      ),
      supabase.from('tbl_Match_Participants').select('id', { count: 'exact', head: true }).eq('match_id', matchId),
      supabase.from('tbl_Match_Events').select('id', { count: 'exact', head: true }).eq('match_id', matchId),
    ])
  if (participantsCount.error || eventsCount.error) return fail('Nie udało się odczytać meczu z bazy.')

  const countryById = new Map(countries.map((c) => [c.id, c]))
  const codesByPerson = new Map<string, string[]>()
  for (const link of personCountries) {
    const code = countryById.get(link.country_id)?.fifa_code
    if (!code) continue
    codesByPerson.set(link.person_id, [...(codesByPerson.get(link.person_id) ?? []), code])
  }
  const people: DbPerson[] = peopleRows.map((p) => ({
    id: p.id,
    firstName: p.first_name,
    lastName: p.last_name,
    nickname: p.nickname,
    birthDate: p.birth_date,
    birthCityId: p.birth_city_id,
    countryCodes: codesByPerson.get(p.id) ?? [],
  }))
  const cities = cityRows.map((c) => ({
    id: c.id,
    name: c.city_name ?? '',
    countryName: c.current_country_id ? countryById.get(c.current_country_id)?.name ?? null : null,
  }))
  const otherNames = new Map<string, string[]>()
  for (const n of clubNames) otherNames.set(n.club_id, [...(otherNames.get(n.club_id) ?? []), n.name])
  const teamByClub = new Map(teamRows.map((t) => [t.club_id, t.id]))
  const clubs = clubRows.map((c) => ({
    id: c.id,
    name: c.name ?? '',
    cityId: c.club_city_id,
    otherNames: otherNames.get(c.id) ?? [],
    teamId: teamByClub.get(c.id) ?? null,
    wikidataId: c.wikidata_id,
  }))

  // Identyfikatory spoza bazy: opis z Wikidata (czy to klub, nazwa) — tylko sprawdzony klub zapisze się przy klubie.
  const extraWarnings: ImportIssue[] = []
  const clubWikidata = new Map<string, WikidataRef>()
  const wikidataIds = await wikidataIdsPromise
  if (!wikidataIds) {
    extraWarnings.push({ line: null, message: 'nie udało się sprawdzić linków klubów w Wikipedii — kluby dopasowane tylko po nazwie' })
  } else if (wikidataIds.size) {
    const clubNameById = new Map(clubs.filter((c) => c.wikidataId).map((c) => [c.wikidataId as string, c.name]))
    const unknown = [...new Set(wikidataIds.values())].filter((id) => !clubNameById.has(id))
    const info = unknown.length ? await fetchWikidataInfo(unknown).catch(() => null) : new Map()
    if (!info) extraWarnings.push({ line: null, message: 'nie udało się sprawdzić identyfikatorów klubów w Wikidata — nowe identyfikatory nie zapiszą się przy klubach' })
    for (const [link, id] of wikidataIds) {
      const known = clubNameById.get(id)
      const described = info?.get(id)
      clubWikidata.set(
        link,
        known !== undefined
          ? { id, label: known, isClub: null }
          : { id: described?.id ?? id, label: described?.label ?? null, isClub: described ? described.isClub : false }
      )
    }
  }
  const stadiums = stadiumRows.map((s) => ({
    id: s.id,
    name: s.name ?? '',
    cityId: s.stadium_city_id,
    otherNames: (stadiumPeriods.get(s.id) ?? []).map((period) => period.name),
  }))

  // Występy (z klubem) tylko dla zawodników dopasowanych pewnie — do porównania klubu z sąsiednimi meczami.
  const indexed = indexPeople(people)
  const foundIds = [
    ...new Set(
      parsed.data.players
        .map((p) => matchPerson(p, indexed, () => null).personId)
        .filter((id): id is string => id !== null)
    ),
  ]
  const appearances: DbClubAppearance[] = []
  if (foundIds.length) {
    const rows = await fetchAllRows<{ id: string; person_id: string; match_id: string; club_team_id: string | null }>((from, to) =>
      supabase
        .from('tbl_Match_Participants')
        .select('id, person_id, match_id, club_team_id')
        .eq('role', 'PLAYER')
        .in('person_id', foundIds)
        .neq('match_id', matchId)
        .order('id')
        .range(from, to)
    )
    const dateByMatch = new Map(matchRows.map((m) => [m.id, m.match_date]))
    const clubByTeam = new Map(teamRows.map((t) => [t.id, t.club_id]))
    for (const r of rows) {
      const date = dateByMatch.get(r.match_id)
      if (date) appearances.push({ personId: r.person_id, date, clubId: r.club_team_id ? clubByTeam.get(r.club_team_id) ?? null : null })
    }
  }

  const db: ImportDb = { people, cities, clubs, stadiums, appearances, clubWikidata }
  // Kraje drużyn meczu — reprezentowany kraj nowych osób.
  const { data: matchTeams } = await supabase.from('tbl_Teams').select('id, country_id').in('id', [match.home_team_id, match.away_team_id])
  const countryIdOfTeam = new Map((matchTeams ?? []).map((t) => [t.id as string, (t.country_id as string | null) ?? null]))
  const stadium = match.match_stadium_id ? stadiums.find((s) => s.id === match.match_stadium_id) : undefined
  const preview = buildImportPreview(parsed.data, [...parsed.warnings, ...extraWarnings], db, {
    matchDate: match.match_date,
    matchTime: match.match_time,
    attendance: match.attendance,
    stadiumId: match.match_stadium_id,
    cityId: match.match_city_id ?? stadium?.cityId ?? null,
    homeTeamName: match.home_team_name,
    awayTeamName: match.away_team_name,
    homeFifa: match.home_team_fifa_code,
    competitionName: match.competition_name,
    finalScore: (eventsCount.count ?? 0) > 0 ? match.final_score : null,
    existingParticipants: participantsCount.count ?? 0,
    homeCountryId: countryIdOfTeam.get(match.home_team_id) ?? null,
    awayCountryId: countryIdOfTeam.get(match.away_team_id) ?? null,
    homeTeamId: match.home_team_id,
    awayTeamId: match.away_team_id,
  })
  // Zdarzenia (etap 4) dopasowuje formularz zdarzeń — do składu w formularzu, nie do zapisanego.
  return { ok: true, preview }
}
