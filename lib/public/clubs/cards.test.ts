import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { decodePlayerClubs, type PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import { buildCardRows, cardRate, cardsOf, groupCardsByCountry, groupCardsByPeriod, minutesPerYellow, narrowCardPeriod, partRate, sumCardStats } from '@/lib/public/clubs/cards'
import type { PublicPersonTuple } from '@/lib/public/people'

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
  // m0 — przed mistrzostwami świata 1970 (bez kartek).
  matches: [match('m0', '1970-05-30'), match('m1', '2008-05-01'), match('m2', '2010-05-01'), match('m3', '2012-05-01')],
}
const matches = decodeMatchCatalog(catalog)

function person(id: string, lastName: string): PublicPersonTuple {
  return [id, null, lastName, null, '1980-01-01', null, 0, 0, [0], [], 1, 1]
}
const PLAYED = 4 | 8
const BENCH = 8

const poland: PlayersDataset = {
  version: 1,
  countries: [['Polska', 'POL']],
  people: [person('p-a', 'Alfa'), person('p-b', 'Beta'), person('p-c', 'Gamma')],
  facts: [
    // Alfa: Legia 1970-05-30 (żółta — mecz bez kartek, nie liczy się), Legia 2008 (żółta i czerwona za drugą żółtą),
    // Borussia 2010 (bezpośrednia czerwona), Legia 2012 (bez kartki).
    [0, 0, 1, PLAYED, 0, 0, 1, 0, 90, 0],
    [0, 1, 1, PLAYED, 0, 0, 1, 1, 70, 1],
    [0, 2, 1, PLAYED, 0, 0, 0, 1, 40, 0],
    [0, 3, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Beta: Legia 2008 (żółta). Gamma: Legia 2012 na ławce z żółtą — kartka liczy się do klubu, występ nie.
    [1, 1, 1, PLAYED, 0, 0, 1, 0, 90, 0],
    [2, 3, 1, BENCH, 0, 0, 1, 0, 0, 0],
  ],
}

const polandClubs: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-legia', 'Legia Warszawa', 'POL', 'Polska', 'Warszawa', 'Mazowieckie'],
    ['c-bvb', 'Borussia Dortmund', 'GER', 'Niemcy', 'Dortmund', null],
  ],
  periods: [],
  people: ['p-a', 'p-b', 'p-c'],
  facts: [[0, 0, 0], [0, 1, 0], [0, 2, 1], [0, 3, 0], [1, 1, 0], [2, 3, 0]],
}

const rivals: PlayersDataset = {
  version: 1,
  countries: [['Niemcy', 'GER']],
  people: [person('r-x', 'Iks'), person('r-y', 'Igrek')],
  facts: [
    // Iks: Borussia (klub z kraju reprezentacji), żółta; Igrek: Legia (spoza kraju), bez kartki.
    [0, 1, 2, PLAYED, 0, 0, 1, 0, 90, 0],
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

describe('Kluby → Kartki', () => {
  const rows = buildCardRows(polandPlayers, polandPc, ALL, 'poland')

  it('tylko mecze od 31 maja 1970 r.; żółte z drugą żółtą, kartki = żółte + bezpośrednie czerwone; ławka — sama kartka', () => {
    expect(rows.map((row) => [row.club.id, row.stats.appearances, row.stats.yellow, row.stats.red, row.stats.redSecond, row.stats.redDirect, row.playerIds.size])).toEqual([
      ['c-legia', 3, 4, 1, 1, 0, 2],
      ['c-bvb', 1, 0, 1, 0, 1, 1],
    ])
    const legia = rows[0]
    expect(cardsOf(legia.stats)).toBe(4)
    expect(cardRate(legia.stats)).toBe(4 / 3)
    expect(minutesPerYellow(legia.stats)).toBe((70 + 90 + 90) / 4)
    expect(minutesPerYellow(rows[1].stats)).toBe(Number.POSITIVE_INFINITY)
    expect(legia.first.id).toBe('m1')
    // Mecze z występem: m1 i m3 (m3 — Alfa; Gamma na ławce się nie liczy); Borussia — jeden mecz.
    expect(rows.map((row) => row.matches)).toEqual([2, 1])
    expect(legia.last.id).toBe('m3')
  })

  it('ukarani od najwięcej kartek, bez kartki — liczba; czerwone po kolei', () => {
    const legia = rows[0]
    expect(legia.punished.map((entry) => [entry.player.last_name, entry.appearances, entry.yellowFirst, entry.secondYellow, entry.redDirect, entry.cards])).toEqual([
      ['Alfa', 2, 1, 1, 0, 2],
      ['Beta', 1, 1, 0, 0, 1],
      ['Gamma', 0, 1, 0, 0, 1],
    ])
    expect(legia.unpunished).toBe(0)
    expect(legia.reds.map((red) => [red.player.last_name, red.match.id, red.second])).toEqual([['Alfa', 'm1', true]])
  })

  it('podział Polska: kluby polskie a zagraniczne; Wg krajów i Wg dekad', () => {
    const { stats, players, reds } = sumCardStats(rows)
    expect(players).toBe(2)
    expect([stats.a, stats.b]).toEqual([{ appearances: 3, cards: 4 }, { appearances: 1, cards: 1 }])
    expect(partRate(stats.b)).toBe(1)
    expect(reds.map((red) => red.match.id)).toEqual(['m1', 'm2'])
    expect(buildCardRows(polandPlayers, polandPc, ALL, 'poland', 'foreign').map((row) => row.club.id)).toEqual(['c-bvb'])
    expect(groupCardsByCountry(rows).map((group) => [group.key, group.rows.length, group.stats.yellow])).toEqual([['POL', 1, 4], ['GER', 1, 0]])
    const decades = groupCardsByPeriod(polandPlayers, polandPc, ALL, 'poland', null, 'decade')
    expect(decades.map((group) => [group.label, group.rows.map((row) => `${row.key}:${row.stats.appearances}:${row.stats.yellow}`)])).toEqual([
      ['2011–2020', ['2011:c-legia:1:1']],
      ['2001–2010', ['2001:c-legia:2:3', '2001:c-bvb:1:0']],
    ])
    expect(narrowCardPeriod(decades[1], (row) => row.club.id === 'c-bvb')?.stats.appearances).toBe(1)
    expect(narrowCardPeriod(decades[0], () => false)).toBeNull()
  })

  it('Rywale: klub z kraju reprezentacji zawodnika a spoza kraju', () => {
    const rivalRows = buildCardRows(decodePlayers(rivals, matches), decodePlayerClubs(rivalClubs), ALL, 'rivals')
    const { stats } = sumCardStats(rivalRows)
    expect([stats.a, stats.b]).toEqual([{ appearances: 1, cards: 1 }, { appearances: 1, cards: 0 }])
    const legia = rivalRows.find((row) => row.club.id === 'c-legia')
    expect([legia?.punished.length, legia?.unpunished]).toEqual([0, 1])
    expect(rivalRows.find((row) => row.club.id === 'c-bvb')?.punished[0].team).toEqual({ name: 'Niemcy', fifa: 'GER' })
  })
})
