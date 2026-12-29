import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { decodePlayerClubs, type PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import {
  buildPlayerPaths,
  clubCountLabel,
  groupPathsByClubCount,
  groupPathsByDecade,
  pathForeignShare,
  pathKind,
  pathMatchesQuery,
  sumPathStats,
} from '@/lib/public/clubs/playerPaths'
import type { PublicPersonTuple } from '@/lib/public/people'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'

function match(id: string, date: string): MatchCatalogTuple {
  return [id, date, null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', null, null, 0, 1, 1, 1, 0, null, null, 0, null, null, null, 1, null, null, true]
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['Niemcy', 'GER']],
  competitions: [],
  levels: [],
  matches: [match('m0', '1955-05-01'), match('m1', '2008-05-01'), match('m2', '2010-05-01'), match('m3', '2012-05-01'), match('m4', '1930-05-01')],
}
const matches = decodeMatchCatalog(catalog)

function person(id: string, lastName: string): PublicPersonTuple {
  return [id, null, lastName, null, '1980-01-01', null, 0, 0, [0], [], 1, 1]
}
const PLAYED = 4 | 8
const BENCH = 8

const players: PlayersDataset = {
  version: 1,
  countries: [['Polska', 'POL']],
  people: [person('p-a', 'Alfa'), person('p-b', 'Beta'), person('p-c', 'Gamma'), person('p-d', 'Delta'), person('p-e', 'Epsilon')],
  facts: [
    // Alfa: CWKS (Legia) 1955, Legia 2008, Borussia 2010 (gol), znów Legia 2012 — trzy etapy, dwa kluby.
    [0, 0, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 1, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 2, 1, PLAYED, 1, 0, 0, 0, 90, 0],
    [0, 3, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Beta: Legia 2008, mecz bez klubu („Brak klubu”) 2010 (gol), Legia 2012 — jeden etap.
    [1, 1, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [1, 2, 1, PLAYED, 1, 0, 0, 0, 90, 0],
    [1, 3, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Gamma: tylko ławka — bez ścieżki.
    [2, 1, 1, BENCH, 0, 0, 0, 0, 0, 0],
    // Delta: Pogoń Lwów 1930 (wtedy Polska), Borussia 2012.
    [3, 4, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [3, 3, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Epsilon: tylko mecz bez klubu — bez ścieżki.
    [4, 2, 1, PLAYED, 0, 0, 0, 0, 90, 0],
  ],
}

const clubsDataset: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-legia', 'Legia Warszawa', 'POL', 'Polska', 'Warszawa', 'Mazowieckie'],
    ['c-bvb', 'Borussia Dortmund', 'GER', 'Niemcy', 'Dortmund', null],
    ['c-pogon', 'Pogoń Lwów', 'UKR', 'Ukraina', 'Lwów', null],
    [UNKNOWN_CLUB_ID, 'Brak klubu', null, null],
  ],
  periods: [[0, 'CWKS Warszawa', '1950-05-01', '1957-01-25']],
  countries: [
    [2, 'POL', 'Polska', null, '1939-09-16'],
    [2, 'UKR', 'Ukraina', '1991-08-24', null],
  ],
  people: ['p-a', 'p-b', 'p-c', 'p-d', 'p-e'],
  facts: [[0, 0, 0], [0, 1, 0], [0, 2, 1], [0, 3, 0], [1, 1, 0], [1, 2, 3], [1, 3, 0], [2, 1, 0], [3, 4, 2], [3, 3, 1], [4, 2, 3]],
}

const decodedPlayers = decodePlayers(players, matches)
const playerClubs = decodePlayerClubs(clubsDataset)
const ALL = new Uint8Array(matches.length).fill(1)

describe('Kluby → Zawodnicy', () => {
  const paths = buildPlayerPaths(decodedPlayers, playerClubs, ALL)
  const byName = (name: string, list = paths) => list.find((path) => path.player.last_name === name)

  it('etapy z dni meczów: powrót do klubu to osobny etap, nazwa i kraj z dnia meczu', () => {
    expect(paths.map((path) => path.player.last_name)).toEqual(['Alfa', 'Beta', 'Delta'])
    const alfa = byName('Alfa')
    expect(alfa?.spells.map((spell) => [spell.club.id, spell.names, spell.matches, spell.goals, spell.from.id, spell.to.id])).toEqual([
      ['c-legia', ['CWKS Warszawa', 'Legia Warszawa'], 2, 0, 'm0', 'm1'],
      ['c-bvb', ['Borussia Dortmund'], 1, 1, 'm2', 'm2'],
      ['c-legia', ['Legia Warszawa'], 1, 0, 'm3', 'm3'],
    ])
    expect([alfa?.clubs, alfa?.countries, alfa?.changes, alfa?.matches, alfa?.goals, alfa?.polish, alfa?.foreign, alfa?.debutYear]).toEqual([2, 2, 2, 4, 1, 3, 1, 1955])
    const delta = byName('Delta')
    expect(delta?.spells.map((spell) => [spell.club.id, spell.countryThen.name, spell.location])).toEqual([
      ['c-pogon', 'Polska', 'polish'],
      ['c-bvb', 'Niemcy', 'foreign'],
    ])
    expect(delta?.countries).toBe(2)
  })

  it('mecz bez klubu: liczy się do meczów i goli, nie do klubów i nie przerywa etapu', () => {
    const beta = byName('Beta')
    expect(beta?.spells.map((spell) => [spell.club.id, spell.matches])).toEqual([['c-legia', 2]])
    expect([beta?.matches, beta?.goals, beta?.polish, beta?.foreign, beta?.changes]).toEqual([3, 1, 2, 0, 0])
    expect(pathForeignShare(beta!)).toBe(0)
  })

  it('filtry wybierają mecze; Polskie / Zagraniczne — tylko mecze jako gracz takich klubów', () => {
    const withoutBvbMatch = new Uint8Array(ALL)
    withoutBvbMatch[matches.find((entry) => entry.id === 'm2')!.idx] = 0
    const alfa = byName('Alfa', buildPlayerPaths(decodedPlayers, playerClubs, withoutBvbMatch))
    expect(alfa?.spells.map((spell) => [spell.club.id, spell.matches])).toEqual([['c-legia', 3]])
    expect(alfa?.debutYear).toBe(1955)

    const foreign = buildPlayerPaths(decodedPlayers, playerClubs, ALL, 'foreign')
    expect(foreign.map((path) => [path.player.last_name, path.clubs, path.matches, path.goals])).toEqual([['Alfa', 1, 1, 1], ['Delta', 1, 1, 0]])
    expect(pathForeignShare(foreign[0])).toBe(1)
  })

  it('szukaj: nazwisko albo klub ścieżki, także dawna nazwa', () => {
    expect(paths.filter((path) => pathMatchesQuery(path, 'cwks')).map((path) => path.player.last_name)).toEqual(['Alfa', 'Beta'])
    expect(paths.filter((path) => pathMatchesQuery(path, 'delta')).map((path) => path.player.last_name)).toEqual(['Delta'])
    expect(paths.filter((path) => pathMatchesQuery(path, 'borussia')).map((path) => path.player.last_name)).toEqual(['Alfa', 'Delta'])
  })

  it('droga zawodnika: tylko polskie, wyjechali, wrócili (także debiut z zagranicy), tylko zagraniczne', () => {
    expect([byName('Alfa'), byName('Beta'), byName('Delta')].map((path) => pathKind(path!))).toEqual(['cameBack', 'onlyPolish', 'wentAbroad'])
    const of = (...locations: Array<'polish' | 'foreign' | null>) => pathKind({ spells: locations.map((location) => ({ location })) })
    expect(of('foreign', 'polish')).toBe('cameBack')
    expect(of('polish', 'foreign', 'polish', 'foreign')).toBe('cameBack')
    expect(of('polish', null, 'foreign')).toBe('wentAbroad')
    expect(of('foreign', 'foreign')).toBe('onlyForeign')
    expect(of(null)).toBeNull()
  })

  it('grupy: wg liczby klubów (od 1) i wg dekady debiutu (od najnowszej); podział według drogi zawodnika', () => {
    const byClubs = groupPathsByClubCount(paths)
    expect(byClubs.map((group) => [group.label, group.paths.map((path) => path.player.last_name)])).toEqual([
      ['1 klub', ['Beta']],
      ['2 kluby', ['Alfa', 'Delta']],
    ])
    const decades = groupPathsByDecade(paths)
    expect(decades.map((group) => [group.label, group.stats.players])).toEqual([['2001–2010', 1], ['1951–1960', 1], ['1921–1930', 1]])
    const stats = sumPathStats(paths)
    expect([stats.players, stats.clubs, stats.withForeign, stats.onlyPolish, stats.wentAbroad, stats.cameBack, stats.onlyForeign]).toEqual([3, 5, 2, 1, 1, 1, 0])
    expect([clubCountLabel(5), clubCountLabel(12), clubCountLabel(22)]).toEqual(['5 klubów', '12 klubów', '22 kluby'])
  })
})
