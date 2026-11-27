// Sędziowie meczów Polski (get_public_referees_data, migracja 067) — dekodowanie zbioru i bilans.
// Wiersz „sędzia w meczu” wskazuje wspólny obiekt meczu z katalogu (row.match), jak u piłkarzy i trenerów.
// Bilans i bramki z perspektywy Polski (jak dotychczasowa lista sędziów); karne = remis.

import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import {
  ageOn,
  decodePersonBase,
  displayName,
  POLISH_COLLATOR,
  type PersonAge,
  type PublicCountryTuple,
  type PublicPersonBase,
  type PublicPersonTuple,
} from '@/lib/public/people'

// [personIdx, matchIdx (katalog)]
export type RefereeFactTuple = [number, number]

export type RefereesDataset = {
  version: number
  countries: PublicCountryTuple[]
  people: PublicPersonTuple[]
  facts: RefereeFactTuple[]
}

export type RefereeRow = {
  match: PublicMatch
  // Wynik i bramki Polski (null / 0 = mecz bez wyniku).
  outcome: 'W' | 'D' | 'L' | null
  goalsFor: number
  goalsAgainst: number
  // Wiek sędziego w dniu meczu (null = brak daty urodzenia).
  age: PersonAge | null
}

export type PublicReferee = PublicPersonBase & {
  // Wiersze chronologicznie (data, potem numer meczu w katalogu).
  rows: RefereeRow[]
}

const decoded = new WeakMap<RefereesDataset, PublicReferee[]>()

// `matches` = zdekodowany katalog z tej samej wersji danych (numery meczów muszą się zgadzać).
export function decodeReferees(dataset: RefereesDataset, matches: readonly PublicMatch[]): PublicReferee[] {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const referees: PublicReferee[] = dataset.people.map((person) => ({ ...decodePersonBase(person, dataset.countries), rows: [] }))
  for (const [personIdx, matchIdx] of dataset.facts) {
    const match = matches[matchIdx]
    const referee = referees[personIdx]
    if (!match || !referee) continue
    const side = match.polandSide
    const hasScore = match.finalScore !== null && side !== 0
    referee.rows.push({
      match,
      outcome: hasScore ? outcomeForSide(match, side) : null,
      goalsFor: hasScore ? goalsOfSide(match, side) : 0,
      goalsAgainst: hasScore ? goalsOfSide(match, otherSide(side)) : 0,
      age: ageOn(referee.birth_date, match.date),
    })
  }
  for (const referee of referees) {
    referee.rows.sort((a, b) => a.match.date.localeCompare(b.match.date) || a.match.idx - b.match.idx)
  }
  referees.sort((a, b) => POLISH_COLLATOR.compare(displayName(a), displayName(b)))

  decoded.set(dataset, referees)
  return referees
}

export type RefereeStats = {
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
}

// Bilans Polski w meczach sędziego.
export function refereeStats(rows: readonly RefereeRow[]): RefereeStats {
  const stats: RefereeStats = { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0 }
  for (const row of rows) {
    stats.matches += 1
    if (row.outcome === 'W') stats.wins += 1
    else if (row.outcome === 'D') stats.draws += 1
    else if (row.outcome === 'L') stats.losses += 1
    stats.scored += row.goalsFor
    stats.conceded += row.goalsAgainst
  }
  return stats
}
