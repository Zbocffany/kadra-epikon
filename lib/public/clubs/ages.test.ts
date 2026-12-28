import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { decodePlayerClubs, type PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import { ageGap, averageAge, buildAgeRows, groupAgesByCountry, groupAgesByPeriod, narrowAgePeriod, partAverage, sumAgeStats } from '@/lib/public/clubs/ages'
import { ageOn, type PublicPersonTuple } from '@/lib/public/people'

// Polska (gospodarz) – Niemcy; kraj rywala (opponentCountry) — Niemcy.
function match(id: string, date: string): MatchCatalogTuple {
  return [id, date, null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', null, null, 0, 1, 1, 1, 0, null, null, 0, null, null, null, 1, null, null, true, 0]
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [['k-ger', 'Niemcy', 'GER']],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['Niemcy', 'GER']],
  competitions: [],
  levels: [],
  matches: [match('m0', '1930-05-01'), match('m1', '2008-05-01'), match('m2', '2010-05-01'), match('m3', '2012-05-01')],
}
const matches = decodeMatchCatalog(catalog)
const idx = (id: string) => matches.find((entry) => entry.id === id)!.idx
const days = (birth: string, id: string) => ageOn(birth, matches[idx(id)].date)!.totalDays

function person(id: string, lastName: string, birth: string | null): PublicPersonTuple {
  return [id, null, lastName, null, birth, null, 0, 0, [0], [], 1, 1]
}
const PLAYED = 4 | 8

const poland: PlayersDataset = {
  version: 1,
  countries: [['Polska', 'POL']],
  people: [person('p-a', 'Alfa', '1980-01-01'), person('p-b', 'Beta', '1990-05-01'), person('p-c', 'Gamma', null), person('p-d', 'Delta', '1905-05-01')],
  facts: [
    // Alfa: Legia 2008, Borussia 2010, Legia 2012.
    [0, 1, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 2, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 3, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Beta: Legia 2008 (18 lat). Gamma: Legia 2012, bez daty urodzenia. Delta: Pogoń Lwów 1930 (wtedy Polska).
    [1, 1, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [2, 3, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [3, 0, 1, PLAYED, 0, 0, 0, 0, 90, 0],
  ],
}

const polandClubs: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-legia', 'Legia Warszawa', 'POL', 'Polska', 'Warszawa', 'Mazowieckie'],
    ['c-bvb', 'Borussia Dortmund', 'GER', 'Niemcy', 'Dortmund', null],
    ['c-pogon', 'Pogoń Lwów', 'UKR', 'Ukraina', 'Lwów', null],
  ],
  periods: [],
  countries: [[2, 'POL', 'Polska', null, '1939-09-16'], [2, 'UKR', 'Ukraina', '1991-08-24', null]],
  people: ['p-a', 'p-b', 'p-c', 'p-d'],
  facts: [[0, 1, 0], [0, 2, 1], [0, 3, 0], [1, 1, 0], [2, 3, 0], [3, 0, 2]],
}

const rivals: PlayersDataset = {
  version: 1,
  countries: [['Niemcy', 'GER']],
  people: [person('r-x', 'Iks', '1985-05-01'), person('r-y', 'Igrek', '1980-05-01')],
  facts: [
    // Iks: Borussia (klub z kraju reprezentacji); Igrek: Legia (spoza kraju).
    [0, 1, 2, PLAYED, 0, 0, 0, 0, 90, 0],
    [1, 1, 2, PLAYED, 0, 0, 0, 0, 90, 0],
  ],
}

const rivalClubs: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-legia', 'Legia Warszawa', 'POL', 'Polska', 'Warszawa', 'Mazowieckie'],
    ['c-bvb', 'Borussia Dortmund', 'GER', 'Niemcy', 'Dortmund', null],
  ],
  periods: [],
  people: ['r-x', 'r-y'],
  facts: [[0, 1, 1], [1, 1, 0]],
}

const ALL = new Uint8Array(matches.length).fill(1)
const polandPlayers = decodePlayers(poland, matches)
const polandPc = decodePlayerClubs(polandClubs)

describe('Kluby → Wiek', () => {
  const rows = buildAgeRows(polandPlayers, polandPc, ALL, 'poland')

  it('wiek z występów: średnia z sum, występ bez daty urodzenia liczy się tylko do występów', () => {
    expect(rows.map((row) => [row.club.id, row.stats.appearances, row.stats.aged, row.playerIds.size])).toEqual([
      ['c-legia', 4, 3, 3],
      ['c-bvb', 1, 1, 1],
      ['c-pogon', 1, 1, 1],
    ])
    const legia = rows[0]
    const expected = (days('1980-01-01', 'm1') + days('1980-01-01', 'm3') + days('1990-05-01', 'm1')) / 3
    expect(averageAge(legia.stats)).toBe(expected)
    expect(legia.stats.youngest?.player.last_name).toBe('Beta')
    expect(legia.stats.oldest?.player.last_name).toBe('Alfa')
    expect(legia.stats.oldest?.match.id).toBe('m3')
  })

  it('zawodnicy klubu: od najmłodszego przy pierwszym występie, wiek przy pierwszym i ostatnim; bez daty — na końcu', () => {
    const legia = rows[0]
    expect(legia.players.map((entry) => [entry.player.last_name, entry.appearances, entry.first.id, entry.last.id])).toEqual([
      ['Beta', 1, 'm1', 'm1'],
      ['Alfa', 2, 'm1', 'm3'],
      ['Gamma', 1, 'm3', 'm3'],
    ])
    expect(legia.players[1].lastAge).toBe(days('1980-01-01', 'm3'))
    expect(legia.players[2].firstAge).toBeNull()
  })

  it('podział Polska: kluby polskie (także Pogoń Lwów przed wojną) a zagraniczne; różnica zagraniczne − polskie', () => {
    const { stats, players } = sumAgeStats(rows)
    expect(players).toBe(4)
    expect([stats.a.n, stats.b.n]).toEqual([4, 1])
    expect(ageGap(stats)).toBe(days('1980-01-01', 'm2') - (partAverage(stats.a) ?? 0))
    expect(stats.youngest?.player.last_name).toBe('Beta')
    expect(stats.oldest?.player.last_name).toBe('Alfa')
    const foreign = buildAgeRows(polandPlayers, polandPc, ALL, 'poland', 'foreign')
    expect(foreign.map((row) => row.club.id)).toEqual(['c-bvb'])
  })

  it('Wg krajów (obecny kraj) i Wg dekad (liczby klubu z okresu)', () => {
    const countries = groupAgesByCountry(rows)
    expect(countries.map((group) => [group.key, group.rows.length, group.stats.appearances])).toEqual([['POL', 1, 4], ['GER', 1, 1], ['UKR', 1, 1]])
    expect(countries[2].otherCountryClubs).toEqual([{ club: 'Pogoń Lwów', name: 'Polska', fromYear: 1930, toYear: 1930 }])
    const decades = groupAgesByPeriod(polandPlayers, polandPc, ALL, 'poland', null, 'decade')
    expect(decades.map((group) => [group.label, group.rows.map((row) => `${row.key}:${row.stats.appearances}`)])).toEqual([
      ['2011–2020', ['2011:c-legia:2']],
      ['2001–2010', ['2001:c-legia:2', '2001:c-bvb:1']],
      ['1921–1930', ['1921:c-pogon:1']],
    ])
    expect(narrowAgePeriod(decades[1], (row) => row.club.id === 'c-bvb')?.stats.appearances).toBe(1)
    expect(narrowAgePeriod(decades[0], () => false)).toBeNull()
  })

  it('Rywale: klub z kraju reprezentacji zawodnika a spoza kraju', () => {
    const rivalRows = buildAgeRows(decodePlayers(rivals, matches), decodePlayerClubs(rivalClubs), ALL, 'rivals')
    const { stats } = sumAgeStats(rivalRows)
    expect([stats.a.n, stats.b.n]).toEqual([1, 1])
    expect(partAverage(stats.a)).toBe(days('1985-05-01', 'm1'))
    expect(partAverage(stats.b)).toBe(days('1980-05-01', 'm1'))
    expect(rivalRows.find((row) => row.club.id === 'c-bvb')?.players[0].team).toEqual({ name: 'Niemcy', fifa: 'GER' })
  })
})
