// Rywale Polski (karta Kraje, zakładka Mecze) — liczone z katalogu meczów (format 3, migracja 070).
//
// Wiersz = kraj-następca z doliczonymi poprzednikami (ZSRR w wierszu Rosji, RFN w wierszu Niemiec) — ta sama
// definicja następstwa co dotychczasowa lista krajów i mapa w Statystykach (football_successor_of w SQL).
// Części wiersza = kolejne okresy, w których Polska grała z danym krajem z dnia meczu (Niemcy → RFN → Niemcy).
// Konfederacja = przynależność rywala w dniu meczu (okresy z admina, inaczej obecna konfederacja kraju).

import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch, type VenueType } from '@/lib/public/matches/catalog'
import { FEDERATION_OPTIONS } from '@/lib/public/filters/matchFilters'
import { numberInOrder } from '@/lib/public/numbering'
import { POLISH_COLLATOR } from '@/lib/public/people'

// Mecze do zestawień rywali: rozegrane, liczone do statystyk, z reprezentacją kraju, bez walkowerów
// (jak bilans na kartach Mecze, Trenerzy i Miasta i stadiony).
export function isCountryStatsMatch(match: PublicMatch): boolean {
  return match.status === 'FINISHED'
    && match.isStatsMatch
    && match.resultType !== 'WALKOVER'
    && match.polandSide !== 0
    && match.opponentCountryId !== null
}

export type CountryStats = {
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Średnia punktów na mecz (3 za zwycięstwo, 1 za remis; karne = remis); null = brak meczów.
  pointsPerMatch: number | null
  fromYear: number
  toYear: number
}

// Bilans i bramki z perspektywy Polski.
export function countryStats(matches: readonly PublicMatch[]): CountryStats {
  const stats: CountryStats = { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, pointsPerMatch: null, fromYear: 0, toYear: 0 }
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
  }
  if (stats.matches > 0) stats.pointsPerMatch = (stats.wins * 3 + stats.draws) / stats.matches
  return stats
}

export type CountryPart = {
  key: string
  countryId: string
  name: string
  fifa: string | null
  // Mecze chronologicznie.
  matches: PublicMatch[]
  stats: CountryStats
}

export type CountryRow = {
  // Id kraju-następcy (wiersz i link do strony kraju).
  key: string
  name: string
  fifa: string | null
  // Poprzednicy z meczami na liście (bez samego następcy), w kolejności pierwszego meczu — np. ["ZSRR"].
  predecessors: string[]
  // Kolejne okresy gry z krajem z dnia meczu (jedna część = wiersz bez poprzedników).
  parts: CountryPart[]
  // Mecze chronologicznie.
  matches: PublicMatch[]
  stats: CountryStats
}

export function compareMatches(a: PublicMatch, b: PublicMatch): number {
  return a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.idx - b.idx
}

// Okresy: nowa część za każdym razem, gdy w kolejnych meczach zmienia się kraj z dnia meczu.
function splitParts(sorted: readonly PublicMatch[]): CountryPart[] {
  const parts: Array<Omit<CountryPart, 'stats'>> = []
  for (const match of sorted) {
    const countryId = match.opponentCountryId as string
    const last = parts[parts.length - 1]
    if (last && last.countryId === countryId) {
      last.matches.push(match)
      continue
    }
    parts.push({
      key: `${countryId}:${match.idx}`,
      countryId,
      name: match.opponentCountryName ?? '—',
      fifa: match.opponentCountryFifa,
      matches: [match],
    })
  }
  return parts.map((part) => ({ ...part, stats: countryStats(part.matches) }))
}

// Wiersze rywali z podanych meczów (tylko mecze z isCountryStatsMatch).
export function buildCountryRows(matches: readonly PublicMatch[]): CountryRow[] {
  const bySuccessor = new Map<string, { name: string; fifa: string | null; matches: PublicMatch[] }>()
  for (const match of matches) {
    const key = match.opponentSuccessorId ?? match.opponentCountryId
    if (!key) continue
    let entry = bySuccessor.get(key)
    if (!entry) {
      entry = {
        name: match.opponentSuccessorName ?? match.opponentCountryName ?? '—',
        fifa: match.opponentSuccessorId ? match.opponentSuccessorFifa : match.opponentCountryFifa,
        matches: [],
      }
      bySuccessor.set(key, entry)
    }
    entry.matches.push(match)
  }
  return [...bySuccessor.entries()].map(([key, entry]) => {
    const sorted = [...entry.matches].sort(compareMatches)
    const parts = splitParts(sorted)
    const predecessors: string[] = []
    for (const part of parts) {
      if (part.countryId !== key && !predecessors.includes(part.name)) predecessors.push(part.name)
    }
    return { key, name: entry.name, fifa: entry.fifa, predecessors, parts, matches: sorted, stats: countryStats(sorted) }
  })
}

// Bilans według miejsca meczu — Polska u siebie / na wyjeździe / na neutralnym (karta Rywale → Ogólne, 2026-12-28:
// dymek kolumny Mecze, linijka nad meczami w rozwinięciu, szczegóły kraju na mapie; pomysł z TODO 2026-12-10 —
// „z Niemcami: u siebie 6-3-2, na wyjeździe 2-4-7”). Mecz bez wpisanego miejsca — pominięty.
export type VenueRecord = { matches: number; wins: number; draws: number; losses: number }
export type VenueRecords = Record<VenueType, VenueRecord>
export const VENUE_ORDER: readonly VenueType[] = ['HOME', 'AWAY', 'NEUTRAL']

export function venueRecords(matches: readonly PublicMatch[]): VenueRecords {
  const empty = (): VenueRecord => ({ matches: 0, wins: 0, draws: 0, losses: 0 })
  const records: VenueRecords = { HOME: empty(), AWAY: empty(), NEUTRAL: empty() }
  for (const match of matches) {
    if (!match.polandVenue) continue
    const record = records[match.polandVenue]
    record.matches += 1
    const outcome = outcomeForSide(match, match.polandSide)
    if (outcome === 'W') record.wins += 1
    else if (outcome === 'D') record.draws += 1
    else if (outcome === 'L') record.losses += 1
  }
  return records
}

// Widok „Pierwszy mecz” (2026-12-28, decyzje użytkownika): pierwszy mecz z każdym rywalem z całej historii (bez
// filtrów) i numer rywala — kolejność pierwszych meczów (`numberInOrder`, zasada §22: ten sam mecz = ten sam numer;
// w meczu jest jeden rywal, więc ex aequo się nie zdarza). Liczby wiersza — z całej historii; filtry karty wybierają
// tylko, czyje pierwsze mecze widać (jak Pożegnania w Piłkarzach). Rywal z poprzednikiem: pierwszy mecz z kimkolwiek
// z wiersza (Serbia — mecz z Jugosławią).
export type FirstMatchRow = CountryRow & { number: number; first: PublicMatch }

export function buildFirstMatchRows(matches: readonly PublicMatch[]): FirstMatchRow[] {
  const rows = buildCountryRows(matches)
  const numbers = numberInOrder(rows.map((row) => [row.key, row.matches[0]] as const), compareMatches)
  return rows
    .map((row) => ({ ...row, number: numbers.get(row.key) ?? 0, first: row.matches[0] }))
    .sort((a, b) => a.number - b.number || POLISH_COLLATOR.compare(a.name, b.name))
}

export type FederationGroup = {
  // Skrót konfederacji albo 'none' (poza konfederacjami / brak danych).
  key: string
  label: string
  region: string
  rows: CountryRow[]
  stats: CountryStats
}

const FEDERATION_ORDER = new Map<string, number>(FEDERATION_OPTIONS.map((option, index) => [option.key, index]))

// Widok „Wg konfederacji”: mecze pogrupowane po konfederacji rywala z dnia meczu, w środku kraje.
// Kraj, który zmienił konfederację, pojawia się w obu grupach — każda z meczami ze swojego okresu.
export function groupCountriesByFederation(matches: readonly PublicMatch[]): FederationGroup[] {
  const byFederation = new Map<string, PublicMatch[]>()
  for (const match of matches) {
    const key = match.opponentFederation ?? 'none'
    let list = byFederation.get(key)
    if (!list) {
      list = []
      byFederation.set(key, list)
    }
    list.push(match)
  }
  return [...byFederation.entries()]
    .map(([key, list]) => {
      const option = FEDERATION_OPTIONS.find((candidate) => candidate.key === key)
      return {
        key,
        label: key === 'none' ? 'Bez konfederacji' : key,
        region: option?.region ?? (key === 'none' ? 'mecze z okresów poza konfederacjami' : ''),
        rows: buildCountryRows(list),
        stats: countryStats(list),
      }
    })
    .sort((a, b) => (FEDERATION_ORDER.get(a.key) ?? 99) - (FEDERATION_ORDER.get(b.key) ?? 99) || POLISH_COLLATOR.compare(a.label, b.label))
}
