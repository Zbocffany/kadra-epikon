// Miejsca meczów reprezentacji Polski (karta Miasta i stadiony, zakładka Mecze) — liczone z katalogu meczów.
// Kraj miejsca to kraj z dnia meczu (np. Moskwa: ZSRR, a później Rosja), jak w filtrze „Miejsce rozegrania meczu”.

import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { numberInOrder } from '@/lib/public/numbering'
import { POLISH_COLLATOR } from '@/lib/public/people'

export type VenueKind = 'cities' | 'stadiums'
export type VenueFlag = { name: string; fifa: string | null }
// Przełączniki „Polskie” / „Zagraniczne” (Ogólne): kraj miejsca w dniu meczu — ten sam co flaga w wierszu (jak kraj
// klubu w karcie Kluby: miasto przed wojną polskie, dziś w innym kraju, to mecz w Polsce).
export type VenueLocation = 'polish' | 'foreign'

const POLAND_FIFA = 'POL'

export function venueLocationOf(match: PublicMatch): VenueLocation {
  return match.venueCountryFifa === POLAND_FIFA ? 'polish' : 'foreign'
}

// Mecze do zestawień miejsc: rozegrane, liczone do statystyk, z Polską, bez walkowerów (nie mają miejsca).
export function isVenueStatsMatch(match: PublicMatch): boolean {
  return match.status === 'FINISHED' && match.isStatsMatch && match.resultType !== 'WALKOVER' && match.polandSide !== 0
}

export type VenueStats = {
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Średnia frekwencja z meczów, przy których jest wpisana liczba widzów (null = brak danych).
  attendanceAvg: number | null
  // Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis); null = brak meczów.
  pointsPerMatch: number | null
  fromYear: number
  toYear: number
}

// Bilans i bramki z perspektywy Polski (karne = remis, jak na innych kartach).
export function venueStats(matches: readonly PublicMatch[]): VenueStats {
  const stats: VenueStats = { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, attendanceAvg: null, pointsPerMatch: null, fromYear: 0, toYear: 0 }
  let attendanceSum = 0
  let attendanceCount = 0
  for (const match of matches) {
    stats.matches += 1
    if (stats.fromYear === 0 || match.year < stats.fromYear) stats.fromYear = match.year
    if (match.year > stats.toYear) stats.toYear = match.year
    const outcome = outcomeForSide(match, match.polandSide)
    if (outcome === 'W') stats.wins += 1
    else if (outcome === 'D') stats.draws += 1
    else if (outcome === 'L') stats.losses += 1
    if (match.finalScore) {
      stats.scored += goalsOfSide(match, match.polandSide)
      stats.conceded += goalsOfSide(match, otherSide(match.polandSide))
    }
    if (match.attendance !== null) {
      attendanceSum += match.attendance
      attendanceCount += 1
    }
  }
  if (attendanceCount > 0) stats.attendanceAvg = Math.round(attendanceSum / attendanceCount)
  if (stats.matches > 0) stats.pointsPerMatch = (stats.wins * 3 + stats.draws) / stats.matches
  return stats
}

// Zakładka Frekwencja (2026-12-31, tabela 9 punktów zaakceptowana przez użytkownika): mecz z liczbą widzów — liczba
// większa od zera, a z polem „Z meczami bez kibiców” także 0 (2020–2021); mecze bez liczby nie wchodzą nigdy.
export function hasVenueAttendance(match: PublicMatch, withEmpty: boolean): boolean {
  return match.attendance !== null && (withEmpty || match.attendance > 0)
}

export type VenueAttendance = {
  // Mecze z liczbą widzów (z podanych).
  matches: number
  // Średnia na mecz, zaokrąglona; null = brak meczów z liczbą widzów.
  average: number | null
  // Mecz z największą i najmniejszą widownią (przy równej liczbie — wcześniejszy).
  record: PublicMatch | null
  lowest: PublicMatch | null
  total: number
}

// Frekwencja z meczów (mecze bez liczby widzów pominięte — o tym, czy wchodzą mecze z 0, decyduje wywołujący).
export function venueAttendance(matches: readonly PublicMatch[]): VenueAttendance {
  const result: VenueAttendance = { matches: 0, average: null, record: null, lowest: null, total: 0 }
  for (const match of [...matches].sort(compareMatches)) {
    const attendance = match.attendance
    if (attendance === null) continue
    result.matches += 1
    result.total += attendance
    if (!result.record || attendance > (result.record.attendance ?? 0)) result.record = match
    if (!result.lowest || attendance < (result.lowest.attendance ?? 0)) result.lowest = match
  }
  if (result.matches > 0) result.average = Math.round(result.total / result.matches)
  return result
}

export type VenueRow = {
  // Id miasta albo stadionu.
  key: string
  // Stadion: obecna nazwa i jej krótka wersja (tabela na telefonie; bez krótkiej — pełna); miasto: nazwa w obu polach.
  name: string
  shortName: string
  // Stadion: dawne nazwy z meczów na liście (nazwa z dnia meczu inna niż obecna, migracja 103), od najstarszego meczu.
  formerNames: string[]
  // Stadion: nazwy z dnia meczu inne niż obecna i mecze z uwagą o obiekcie („stary stadion”), z latami — dopisek
  // i dymek przy nazwie. Miasto: pusta lista.
  history: VenueNameHistory[]
  // Stadion: kolejne okresy pod jedną nazwą i uwagą (rozwinięcie jak części kraju w karcie Kraje). Miasto: pusta lista.
  parts: VenuePart[]
  // Dla stadionu: miasto, w którym leży.
  cityId: string | null
  cityName: string | null
  // Miasto: liczba stadionów z meczów na liście (kolumna Stadiony, karta Ogólne). Stadion: 1.
  stadiumCount: number
  // Kraje z dnia meczów (zwykle jeden).
  flags: VenueFlag[]
  // Mecze chronologicznie.
  matches: PublicMatch[]
  stats: VenueStats
}

// Część wiersza stadionu: kolejne mecze pod tą samą nazwą z dnia meczu i z tą samą uwagą o obiekcie (103).
export type VenuePart = {
  key: string
  name: string
  shortName: string
  note: string | null
  // Mecze chronologicznie.
  matches: PublicMatch[]
  stats: VenueStats
}

export type VenueNameHistory = { name: string; note: string | null; fromYear: number; toYear: number }

export function compareMatches(a: PublicMatch, b: PublicMatch): number {
  return a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.idx - b.idx
}

// Nowa część za każdym razem, gdy w kolejnych meczach zmienia się nazwa z dnia meczu albo uwaga o obiekcie.
function splitVenueParts(sorted: readonly PublicMatch[]): VenuePart[] {
  const parts: Array<Omit<VenuePart, 'stats'>> = []
  for (const match of sorted) {
    const name = match.venueStadiumName ?? match.venueStadiumCurrentName ?? '—'
    const note = match.venueStadiumNote
    const last = parts[parts.length - 1]
    if (last && last.name === name && last.note === note) {
      last.matches.push(match)
      continue
    }
    parts.push({ key: `${match.idx}`, name, shortName: match.venueStadiumShortName ?? name, note, matches: [match] })
  }
  return parts.map((part) => ({ ...part, stats: venueStats(part.matches) }))
}

// Historia nazwy: części inne niż obecna nazwa bez uwagi, złączone po nazwie i uwadze (od pierwszego meczu).
function venueNameHistory(parts: readonly VenuePart[], currentName: string): VenueNameHistory[] {
  const byKey = new Map<string, VenueNameHistory>()
  for (const part of parts) {
    if (part.name === currentName && part.note === null) continue
    const key = `${part.name}|${part.note ?? ''}`
    const entry = byKey.get(key)
    if (entry) {
      entry.fromYear = Math.min(entry.fromYear, part.stats.fromYear)
      entry.toYear = Math.max(entry.toYear, part.stats.toYear)
    } else {
      byKey.set(key, { name: part.name, note: part.note, fromYear: part.stats.fromYear, toYear: part.stats.toYear })
    }
  }
  return [...byKey.values()]
}

// Wiersze miast albo stadionów z podanych meczów (mecze bez miasta / stadionu są pomijane).
export function buildVenueRows(matches: readonly PublicMatch[], kind: VenueKind): VenueRow[] {
  const byKey = new Map<string, { row: Omit<VenueRow, 'stats' | 'flags' | 'formerNames' | 'history' | 'parts' | 'stadiumCount'>; flags: Map<string, string | null> }>()
  for (const match of matches) {
    const key = kind === 'cities' ? match.venueCityId : match.venueStadiumId
    const name = kind === 'cities' ? match.venueCityName : match.venueStadiumCurrentName
    if (!key || !name) continue
    let entry = byKey.get(key)
    if (!entry) {
      entry = {
        row: {
          key,
          name,
          shortName: (kind === 'stadiums' ? match.venueStadiumCurrentShortName : null) ?? name,
          cityId: kind === 'stadiums' ? match.venueCityId : null,
          cityName: kind === 'stadiums' ? match.venueCityName : null,
          matches: [],
        },
        flags: new Map(),
      }
      byKey.set(key, entry)
    }
    entry.row.matches.push(match)
    if (match.venueCountryName && !entry.flags.has(match.venueCountryName)) entry.flags.set(match.venueCountryName, match.venueCountryFifa)
  }
  return [...byKey.values()].map(({ row, flags }) => {
    const sorted = [...row.matches].sort(compareMatches)
    const parts = kind === 'stadiums' ? splitVenueParts(sorted) : []
    const history = venueNameHistory(parts, row.name)
    const formerNames = [...new Set(history.map((entry) => entry.name).filter((name) => name !== row.name))]
    const stadiumCount = kind === 'cities' ? new Set(sorted.map((match) => match.venueStadiumId).filter(Boolean)).size : 1
    return {
      ...row,
      formerNames,
      history,
      parts,
      stadiumCount,
      matches: sorted,
      flags: [...flags.entries()].map(([name, fifa]) => ({ name, fifa })),
      stats: venueStats(sorted),
    }
  })
}

export type VenueCountryGroup = {
  key: string
  name: string
  fifa: string | null
  rows: VenueRow[]
  stats: VenueStats
}

// Widok „Wg krajów”: mecze pogrupowane po kraju rozegrania (z dnia meczu), w środku miasta albo stadiony.
export function groupVenuesByCountry(matches: readonly PublicMatch[], kind: VenueKind): VenueCountryGroup[] {
  const byCountry = new Map<string, { name: string; fifa: string | null; matches: PublicMatch[] }>()
  for (const match of matches) {
    const key = match.venueCountryId ?? 'none'
    let group = byCountry.get(key)
    if (!group) {
      group = { name: match.venueCountryName ?? 'Kraj nieznany', fifa: match.venueCountryFifa, matches: [] }
      byCountry.set(key, group)
    }
    group.matches.push(match)
  }
  return [...byCountry.entries()].map(([key, group]) => ({
    key,
    name: group.name,
    fifa: group.fifa,
    rows: buildVenueRows(group.matches, kind),
    stats: venueStats(group.matches),
  }))
}

export type VenueCityGroup = {
  // Id miasta.
  key: string
  name: string
  // Kraje z dnia meczów (zwykle jeden; Moskwa — ZSRR i Rosja).
  flags: VenueFlag[]
  // Stadiony miasta.
  rows: VenueRow[]
  stats: VenueStats
}

// Stadiony → widok „Wg miast” (decyzja użytkownika 2026-12-30: wszystkie miasta, także z jednym stadionem): mecze
// pogrupowane po mieście, w środku stadiony.
export function groupStadiumsByCity(matches: readonly PublicMatch[]): VenueCityGroup[] {
  return buildVenueRows(matches, 'cities').map((city) => ({
    key: city.key,
    name: city.name,
    flags: city.flags,
    rows: buildVenueRows(city.matches, 'stadiums'),
    stats: city.stats,
  }))
}

// Widok „Pierwszy mecz” (decyzja użytkownika 2026-12-30, jak w Rywalach): pierwszy mecz Polski w każdym mieście albo
// na każdym stadionie z całej historii (bez filtrów) i numer miejsca — kolejność pierwszych meczów (`numberInOrder`,
// §22; w meczu jest jedno miejsce, więc ex aequo się nie zdarza). Liczby wiersza — z całej historii; filtry karty
// wybierają tylko, czyje pierwsze mecze widać (jak Pożegnania w Piłkarzach).
export type FirstVenueRow = VenueRow & { number: number; first: PublicMatch }

export function buildFirstVenueRows(matches: readonly PublicMatch[], kind: VenueKind): FirstVenueRow[] {
  const rows = buildVenueRows(matches, kind)
  const numbers = numberInOrder(rows.map((row) => [row.key, row.matches[0]] as const), compareMatches)
  return rows
    .map((row) => ({ ...row, number: numbers.get(row.key) ?? 0, first: row.matches[0] }))
    .sort((a, b) => a.number - b.number || POLISH_COLLATOR.compare(a.name, b.name))
}
