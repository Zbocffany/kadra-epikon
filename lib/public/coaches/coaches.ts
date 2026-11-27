// Trenerzy Polski i rywali (get_public_coaches_data, migracja 066) — dekodowanie zbioru i bilans.
// Wiersz „trener w meczu” wskazuje wspólny obiekt meczu z katalogu (row.match), jak u piłkarzy.
//
// Zasady (ustalone 2026-11-27):
//   * wspólne prowadzenie drużyny: każdy z trenerów dostaje cały mecz (jak UEFA i bilanse osób w Wikipedii),
//     wiersz zna pozostałych trenerów tej drużyny w tym meczu (`partners`);
//   * mecz „w zastępstwie” liczy się trenerowi, który go poprowadził (jak PZPN), ale nie przerywa
//     kadencji trenera, którego zastępował (patrz tenures.ts);
//   * Polak = trener, którego kraje reprezentowane obejmują Polskę (np. Michniewicz, urodzony na Białorusi).

import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch, type Side } from '@/lib/public/matches/catalog'
import {
  decodePersonBase,
  displayName,
  POLISH_COLLATOR,
  type PublicCountryTuple,
  type PublicPersonBase,
  type PublicPersonTuple,
} from '@/lib/public/people'

export type CoachesMode = 'poland' | 'rivals'

// [personIdx, matchIdx (katalog), side, flags]
export type CoachFactTuple = [number, number, number, number]

export type CoachesDataset = {
  version: number
  countries: PublicCountryTuple[]
  people: PublicPersonTuple[]
  facts: CoachFactTuple[]
}

export type CoachPartner = { id: string; name: string }

export type CoachRow = {
  match: PublicMatch
  // Strona drużyny trenera w meczu: 1 = gospodarz, 2 = gość.
  side: Side
  isPoland: boolean
  isSubstitute: boolean
  // Pozostali trenerzy tej samej drużyny w tym meczu (wspólne prowadzenie).
  partners: CoachPartner[]
  // Wynik i bramki z perspektywy drużyny trenera (null / 0 = mecz bez wyniku).
  outcome: 'W' | 'D' | 'L' | null
  goalsFor: number
  goalsAgainst: number
}

export type PublicCoach = PublicPersonBase & {
  coachedPoland: boolean
  coachedAgainstPoland: boolean
  isPolish: boolean
  // Wiersze chronologicznie (data, potem numer meczu w katalogu).
  rows: CoachRow[]
}

const FLAG_POLAND = 1
const FLAG_SUBSTITUTE = 2

const CONTEXT_POLAND = 1
const CONTEXT_AGAINST_POLAND = 2

export function compareRowsChronologically(a: CoachRow, b: CoachRow): number {
  return a.match.date.localeCompare(b.match.date) || a.match.idx - b.match.idx
}

const decoded = new WeakMap<CoachesDataset, PublicCoach[]>()

// `matches` = zdekodowany katalog z tej samej wersji danych (numery meczów muszą się zgadzać).
export function decodeCoaches(dataset: CoachesDataset, matches: readonly PublicMatch[]): PublicCoach[] {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const bases = dataset.people.map((person) => decodePersonBase(person, dataset.countries))

  // Trenerzy jednej drużyny w jednym meczu — do oznaczenia wspólnego prowadzenia.
  const staffByTeam = new Map<string, number[]>()
  for (const [personIdx, matchIdx, side] of dataset.facts) {
    const key = `${matchIdx}:${side}`
    const staff = staffByTeam.get(key)
    if (staff) staff.push(personIdx)
    else staffByTeam.set(key, [personIdx])
  }

  const rowsByPerson: CoachRow[][] = dataset.people.map(() => [])
  for (const [personIdx, matchIdx, rawSide, flags] of dataset.facts) {
    const match = matches[matchIdx]
    const rows = rowsByPerson[personIdx]
    if (!match || !rows) continue
    const side: Side = rawSide === 1 || rawSide === 2 ? rawSide : 0
    const hasScore = match.finalScore !== null && side !== 0
    rows.push({
      match,
      side,
      isPoland: (flags & FLAG_POLAND) !== 0,
      isSubstitute: (flags & FLAG_SUBSTITUTE) !== 0,
      partners: (staffByTeam.get(`${matchIdx}:${rawSide}`) ?? [])
        .filter((other) => other !== personIdx && bases[other])
        .map((other) => ({ id: bases[other].id, name: displayName(bases[other]) })),
      outcome: hasScore ? outcomeForSide(match, side) : null,
      goalsFor: hasScore ? goalsOfSide(match, side) : 0,
      goalsAgainst: hasScore ? goalsOfSide(match, otherSide(side)) : 0,
    })
  }

  const coaches = dataset.people
    .map((person, index): PublicCoach => {
      const base = bases[index]
      const contextBits = person[11]
      return {
        ...base,
        coachedPoland: (contextBits & CONTEXT_POLAND) !== 0,
        coachedAgainstPoland: (contextBits & CONTEXT_AGAINST_POLAND) !== 0,
        isPolish: base.represented_country_fifa_codes.includes('POL') || base.represented_country_names.includes('Polska'),
        rows: rowsByPerson[index].sort(compareRowsChronologically),
      }
    })
    .sort((a, b) => POLISH_COLLATOR.compare(displayName(a), displayName(b)))

  decoded.set(dataset, coaches)
  return coaches
}

// Wiersze trybu: Polska = mecze, w których prowadził Polskę; Rywale = mecze, w których prowadził rywala Polski.
export function rowsOfMode(coach: PublicCoach, mode: CoachesMode): CoachRow[] {
  const isPoland = mode === 'poland'
  return coach.rows.filter((row) => row.isPoland === isPoland)
}

export type CoachStats = {
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Średnia punktów na mecz (3 za zwycięstwo, 1 za remis; karne = remis, jak dotychczas); null = brak meczów.
  pointsPerMatch: number | null
  // Mecze prowadzone wspólnie z innym trenerem / w zastępstwie.
  joint: number
  substitute: number
}

export function coachStats(rows: readonly CoachRow[]): CoachStats {
  const stats: CoachStats = { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, pointsPerMatch: null, joint: 0, substitute: 0 }
  for (const row of rows) {
    stats.matches += 1
    if (row.outcome === 'W') stats.wins += 1
    else if (row.outcome === 'D') stats.draws += 1
    else if (row.outcome === 'L') stats.losses += 1
    stats.scored += row.goalsFor
    stats.conceded += row.goalsAgainst
    if (row.partners.length > 0) stats.joint += 1
    if (row.isSubstitute) stats.substitute += 1
  }
  if (stats.matches > 0) stats.pointsPerMatch = (stats.wins * 3 + stats.draws) / stats.matches
  return stats
}

// Wspólnicy z podanych wierszy (bez powtórzeń, w kolejności pierwszego wspólnego meczu).
export function partnersOf(rows: readonly CoachRow[]): CoachPartner[] {
  const byId = new Map<string, CoachPartner>()
  for (const row of rows) for (const partner of row.partners) if (!byId.has(partner.id)) byId.set(partner.id, partner)
  return [...byId.values()]
}
