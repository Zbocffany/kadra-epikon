// Panel admina → Kontrole (dane bez cache — panel admina zawsze czyta bieżący stan bazy).

import { createServiceRoleClient } from '@/lib/supabase/server'
import type { ActivityCheck } from '@/lib/admin/activityCheck'
import { buildStadiumCheck, type StadiumCheckRow } from '@/lib/admin/stadiumCheck'
import { buildCityCoordinatesCheck, type CityCoordinatesCheckRow } from '@/lib/admin/cityCoordinatesCheck'
import { fetchAllRows } from '@/lib/db/pagination'
import { getAllStadiumNamePeriods } from '@/lib/db/stadiums'

// Kontrola „Aktywność piłkarzy” (migracja 099): osoby do przejrzenia przy danych progach wieku.
export async function getAdminActivityCheck(activeOver: number, inactiveUpto: number): Promise<ActivityCheck> {
  const supabase = createServiceRoleClient()
  const { data, error } = await supabase.rpc('get_admin_activity_check', {
    p_active_over: activeOver,
    p_inactive_upto: inactiveUpto,
  })
  if (error) throw new Error(`get_admin_activity_check: ${error.message}`)
  const check = data as ActivityCheck | null
  return { activeOver, inactiveUpto, rows: check?.rows ?? [] }
}

// Kontrola „Stadiony” (103): mecz w innym mieście niż stadion, długa nazwa bez krótkiej, stadion bez meczów.
// Małe tabele (stadiony, mecze, miasta stadionów i meczów) — liczone w kodzie, bez funkcji SQL.
export async function getAdminStadiumCheck(): Promise<StadiumCheckRow[]> {
  const supabase = createServiceRoleClient()
  const [stadiums, matches, clubs, periods] = await Promise.all([
    fetchAllRows<{ id: string; name: string | null; short_name: string | null; stadium_city_id: string | null }>((from, to) => supabase
      .from('tbl_Stadiums').select('id, name, short_name, stadium_city_id').order('id').range(from, to)),
    fetchAllRows<{ id: string; match_date: string; editorial_status: string; match_city_id: string | null; match_stadium_id: string | null }>((from, to) => supabase
      .from('tbl_Matches').select('id, match_date, editorial_status, match_city_id, match_stadium_id').order('id').range(from, to)),
    fetchAllRows<{ name: string | null; stadium_id: string | null }>((from, to) => supabase
      .from('tbl_Clubs').select('name, stadium_id').not('stadium_id', 'is', null).order('id').range(from, to)),
    getAllStadiumNamePeriods(),
  ])

  const cityIds = [...new Set([...stadiums.map((s) => s.stadium_city_id), ...matches.map((m) => m.match_city_id)].filter((id): id is string => Boolean(id)))]
  const cityNames = new Map<string, string>()
  for (let index = 0; index < cityIds.length; index += 200) {
    const { data, error } = await supabase.from('tbl_Cities').select('id, city_name').in('id', cityIds.slice(index, index + 200))
    if (error) throw new Error(`tbl_Cities: ${error.message}`)
    for (const city of data ?? []) cityNames.set(city.id, city.city_name)
  }
  const clubsByStadium = new Map<string, string[]>()
  for (const club of clubs) {
    if (club.stadium_id && club.name) clubsByStadium.set(club.stadium_id, [...(clubsByStadium.get(club.stadium_id) ?? []), club.name])
  }

  return buildStadiumCheck(
    stadiums.map((s) => ({
      id: s.id,
      name: s.name ?? '',
      shortName: s.short_name,
      cityId: s.stadium_city_id,
      cityName: s.stadium_city_id ? cityNames.get(s.stadium_city_id) ?? null : null,
      periods: periods.get(s.id) ?? [],
      clubs: clubsByStadium.get(s.id) ?? [],
    })),
    matches.map((m) => ({
      id: m.id,
      date: m.match_date,
      editorialStatus: m.editorial_status,
      cityId: m.match_city_id,
      cityName: m.match_city_id ? cityNames.get(m.match_city_id) ?? null : null,
      stadiumId: m.match_stadium_id,
    })),
  )
}

type Embedded<T> = T | T[] | null
const one = <T,>(value: Embedded<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value)

// Kontrola „Współrzędne miast” (2026-12-30): miasta meczów i miasta urodzenia reprezentantów Polski bez współrzędnych.
// Filtry na zagnieżdżonych tabelach (!inner) — baza zwraca tylko wiersze z miastami bez współrzędnych (zwykle zero).
export async function getAdminCityCoordinatesCheck(): Promise<CityCoordinatesCheckRow[]> {
  const supabase = createServiceRoleClient()
  type City = { id: string; city_name: string | null }
  type Person = { id: string; first_name: string | null; last_name: string | null; nickname: string | null; tbl_Cities: Embedded<City> }

  const { data: polandCountry, error: countryError } = await supabase.from('tbl_Countries').select('id').ilike('name', 'Polska').maybeSingle()
  if (countryError) throw new Error(`tbl_Countries: ${countryError.message}`)
  const { data: polandTeams, error: teamsError } = polandCountry
    ? await supabase.from('tbl_Teams').select('id').eq('country_id', polandCountry.id)
    : { data: [], error: null }
  if (teamsError) throw new Error(`tbl_Teams: ${teamsError.message}`)
  const teamIds = (polandTeams ?? []).map((team) => team.id)

  const [matches, participants] = await Promise.all([
    fetchAllRows<{ id: string; match_date: string; tbl_Cities: Embedded<City> }>((from, to) => supabase
      .from('tbl_Matches')
      .select('id, match_date, tbl_Cities!inner(id, city_name)')
      .is('tbl_Cities.latitude', null)
      .neq('editorial_status', 'PARTIAL')
      .order('id').range(from, to) as unknown as PromiseLike<{ data: { id: string; match_date: string; tbl_Cities: Embedded<City> }[] | null; error: { message: string } | null }>),
    teamIds.length === 0 ? Promise.resolve([]) : fetchAllRows<{ id: string; tbl_People: Embedded<Person> }>((from, to) => supabase
      .from('tbl_Match_Participants')
      .select('id, tbl_Matches!inner(editorial_status), tbl_People!inner(id, first_name, last_name, nickname, tbl_Cities!inner(id, city_name))')
      .eq('role', 'PLAYER')
      .in('team_id', teamIds)
      .is('tbl_People.tbl_Cities.latitude', null)
      .neq('tbl_Matches.editorial_status', 'PARTIAL')
      .order('id').range(from, to) as unknown as PromiseLike<{ data: { id: string; tbl_People: Embedded<Person> }[] | null; error: { message: string } | null }>),
  ])

  return buildCityCoordinatesCheck(
    matches.flatMap((match) => {
      const city = one(match.tbl_Cities)
      return city ? [{ cityId: city.id, cityName: city.city_name ?? '', date: match.match_date }] : []
    }),
    participants.flatMap((participant) => {
      const person = one(participant.tbl_People)
      const city = person ? one(person.tbl_Cities) : null
      if (!person || !city) return []
      const personName = [person.first_name, person.last_name].filter(Boolean).join(' ') || person.nickname || '—'
      return [{ cityId: city.id, cityName: city.city_name ?? '', personId: person.id, personName }]
    }),
  )
}
