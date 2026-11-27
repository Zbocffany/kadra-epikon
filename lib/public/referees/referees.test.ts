import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodeReferees, refereeStats, type RefereesDataset } from '@/lib/public/referees/referees'
import type { PublicPersonTuple } from '@/lib/public/people'

// Drużyny: 0 = Polska, 1 = Niemcy, 2 = Anglia.
function match(id: string, date: string, home: number, away: number, homeGoals: number, awayGoals: number, resultType = 'REGULAR_TIME'): MatchCatalogTuple {
  const polandSide = home === 0 ? 1 : away === 0 ? 2 : 0
  return [id, date, null, 'FINISHED', resultType, 'VERIFIED', null, null, home, away, polandSide, homeGoals, awayGoals, null, null, 0, null, null, null, 0, null, null, true]
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['Niemcy', 'GER'], ['Anglia', 'ENG']],
  competitions: [],
  levels: [],
  matches: [
    match('m0', '2016-06-12', 0, 1, 2, 0), // Polska wygrywa u siebie
    match('m1', '2017-03-26', 2, 0, 1, 3), // Polska wygrywa na wyjeździe
    match('m2', '2018-07-01', 1, 0, 1, 1, 'PENALTIES'), // karne = remis
    match('m3', '2019-09-09', 0, 2, 0, 2), // porażka
  ],
}

function person(id: string, lastName: string, birthDate: string | null, represented: number[]): PublicPersonTuple {
  return [id, null, lastName, null, birthDate, null, represented[0] ?? null, represented[0] ?? null, represented, [], 4, 0]
}

const dataset: RefereesDataset = {
  version: 1,
  countries: [['Włochy', 'ITA'], ['Holandia', 'NED']],
  people: [person('r-ors', 'Orsato', '1975-11-23', [0]), person('r-kui', 'Kuipers', null, [1])],
  facts: [[0, 2], [0, 0], [0, 1], [1, 3]],
}

describe('decodeReferees', () => {
  const matches = decodeMatchCatalog(catalog)
  const referees = decodeReferees(dataset, matches)

  it('dekoduje sędziów z krajem i meczami chronologicznie', () => {
    expect(referees.map((r) => r.last_name)).toEqual(['Kuipers', 'Orsato'])
    const orsato = referees[1]
    expect(orsato.represented_country_names).toEqual(['Włochy'])
    expect(orsato.rows.map((row) => row.match.id)).toEqual(['m0', 'm1', 'm2'])
  })

  it('bilans i bramki z perspektywy Polski (karne = remis)', () => {
    expect(refereeStats(referees[1].rows)).toEqual({ matches: 3, wins: 2, draws: 1, losses: 0, scored: 6, conceded: 2 })
    expect(refereeStats(referees[0].rows)).toEqual({ matches: 1, wins: 0, draws: 0, losses: 1, scored: 0, conceded: 2 })
  })

  it('wiek sędziego w dniu każdego meczu (brak daty urodzenia = null)', () => {
    expect(referees[1].rows.map((row) => row.age && [row.age.years, row.age.days])).toEqual([[40, 202], [41, 123], [42, 220]])
    expect(referees[0].rows[0].age).toBeNull()
  })

  it('zapamiętuje dekodowanie dla tego samego zbioru', () => {
    expect(decodeReferees(dataset, matches)).toBe(referees)
  })
})
