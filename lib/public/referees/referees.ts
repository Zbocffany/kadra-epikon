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

// [personIdx, matchIdx (katalog), countryIdx — kraj sędziego w dniu meczu (migracja 082; null / brak = nieznany),
//  groupIdx — następca, do którego ten kraj jest doliczany (084: RFN → Niemcy, ZSRR → Rosja; NRD — sama sobie)]
export type RefereeFactTuple = [number, number, (number | null)?, (number | null)?]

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
  // Kraj sędziego w dniu meczu (Habermann w 1989: NRD; null = nieznany — wtedy kraje osoby).
  country: { name: string; fifa: string | null } | null
  // Następca, do którego kraj jest doliczany, jak na karcie Kraje (RFN → Niemcy; NRD → NRD); null = jak country.
  countryGroup: { name: string; fifa: string | null } | null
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
  for (const [personIdx, matchIdx, countryIdx, groupIdx] of dataset.facts) {
    const match = matches[matchIdx]
    const referee = referees[personIdx]
    if (!match || !referee) continue
    const country = countryIdx === null || countryIdx === undefined ? null : dataset.countries[countryIdx] ?? null
    const group = groupIdx === null || groupIdx === undefined ? null : dataset.countries[groupIdx] ?? null
    const side = match.polandSide
    const hasScore = match.finalScore !== null && side !== 0
    referee.rows.push({
      match,
      outcome: hasScore ? outcomeForSide(match, side) : null,
      goalsFor: hasScore ? goalsOfSide(match, side) : 0,
      goalsAgainst: hasScore ? goalsOfSide(match, otherSide(side)) : 0,
      age: ageOn(referee.birth_date, match.date),
      country: country ? { name: country[0], fifa: country[1] } : null,
      countryGroup: group ? { name: group[0], fifa: group[1] } : country ? { name: country[0], fifa: country[1] } : null,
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
  // Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis, jak u trenerów); null = brak meczów.
  pointsPerMatch: number | null
}

// Bilans Polski w meczach sędziego.
export function refereeStats(rows: readonly RefereeRow[]): RefereeStats {
  const stats: RefereeStats = { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, pointsPerMatch: null }
  for (const row of rows) {
    stats.matches += 1
    if (row.outcome === 'W') stats.wins += 1
    else if (row.outcome === 'D') stats.draws += 1
    else if (row.outcome === 'L') stats.losses += 1
    stats.scored += row.goalsFor
    stats.conceded += row.goalsAgainst
  }
  if (stats.matches > 0) stats.pointsPerMatch = (stats.wins * 3 + stats.draws) / stats.matches
  return stats
}

// Numer sędziego (Nr na karcie): kolejność pierwszego meczu Polski, który sędziował — ze wszystkich meczów, bez filtrów
// (jak numer trenera rywala). Ten sam pierwszy mecz = ten sam numer, następny pomija zajęte miejsca (1, 1, 3) — w danych
// się nie zdarza (jeden sędzia główny w meczu), ale reguła jak u trenerów.
export function numberReferees(referees: readonly PublicReferee[]): Map<string, number> {
  const ordered = referees
    .filter((referee) => referee.rows.length > 0)
    .map((referee) => ({ id: referee.id, first: referee.rows[0].match }))
    .sort((a, b) => a.first.date.localeCompare(b.first.date) || a.first.idx - b.first.idx)
  const numbers = new Map<string, number>()
  let number = 0
  let previousMatchIdx: number | null = null
  for (const [index, { id, first }] of ordered.entries()) {
    if (first.idx !== previousMatchIdx) number = index + 1
    previousMatchIdx = first.idx
    numbers.set(id, number)
  }
  return numbers
}
