import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { buildClubRows, decodePlayerClubs, groupClubsByCountry, sumClubStats, type PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import type { PublicPersonTuple } from '@/lib/public/people'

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
  matches: [match('m0', '1955-05-01'), match('m1', '2010-05-01'), match('m2', '2012-05-01')],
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
  people: [person('p-a', 'Alfa'), person('p-b', 'Beta'), person('p-c', 'Gamma')],
  facts: [
    // Alfa: Legia w 1955 (CWKS) i 2010, gol w 2010; w 2012 Lech.
    [0, 0, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 1, 1, PLAYED, 1, 0, 0, 0, 90, 0],
    [0, 2, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Beta: Legia 2010, dwa gole.
    [1, 1, 1, PLAYED, 2, 0, 0, 0, 90, 0],
    // Gamma: na ławce (Legia) — bez występu.
    [2, 1, 1, BENCH, 0, 0, 0, 0, 0, 0],
  ],
}

const clubsDataset: PlayerClubsDataset = {
  version: 1,
  clubs: [['c-legia', 'Legia Warszawa', 'POL', 'Polska'], ['c-lech', 'Lech Poznań', 'POL', 'Polska'], ['c-bvb', 'Borussia Dortmund', 'GER', 'Niemcy']],
  periods: [[0, 'CWKS Warszawa', '1950-05-01', '1957-01-25']],
  people: ['p-a', 'p-b', 'p-c'],
  facts: [[0, 0, 0], [0, 1, 0], [0, 2, 1], [1, 1, 0], [2, 1, 0]],
}

const decodedPlayers = decodePlayers(players, matches)
const playerClubs = decodePlayerClubs(clubsDataset)
const allowAll = new Uint8Array(matches.length).fill(1)

describe('karta Kluby', () => {
  it('klub zawodnika w meczu z dawnymi nazwami do wyszukiwania', () => {
    expect(playerClubs.clubOf('p-a', 0)?.name).toBe('Legia Warszawa')
    expect(playerClubs.clubOf('p-a', 2)?.name).toBe('Lech Poznań')
    expect(playerClubs.clubOf('p-x', 0)).toBeNull()
    expect(playerClubs.clubs[0].searchNames).toEqual(['Legia Warszawa', 'CWKS Warszawa'])
  })

  it('zawodnicy, mecze, występy i gole tylko z rozegranych występów; dawna nazwa z meczów na liście', () => {
    const rows = buildClubRows(decodedPlayers, playerClubs, allowAll)
    const legia = rows.find((row) => row.club.id === 'c-legia')
    expect(legia?.stats).toEqual({ players: 2, matches: 2, appearances: 3, goals: 3 })
    expect(legia?.formerNames).toEqual(['CWKS Warszawa'])
    expect(legia?.formerNameYears).toEqual([{ name: 'CWKS Warszawa', fromYear: 1955, toYear: 1955 }])
    expect(legia?.players.map((entry) => [entry.player.last_name, entry.appearances, entry.goals])).toEqual([['Alfa', 2, 1], ['Beta', 1, 2]])
    expect(rows.find((row) => row.club.id === 'c-lech')?.stats).toEqual({ players: 1, matches: 1, appearances: 1, goals: 0 })
    expect(rows.find((row) => row.club.id === 'c-bvb')).toBeUndefined()
  })

  it('filtry meczów: bez meczu z 1955 nie ma dawnej nazwy', () => {
    const allowed = new Uint8Array(matches.length).fill(1)
    allowed[0] = 0
    const legia = buildClubRows(decodedPlayers, playerClubs, allowed).find((row) => row.club.id === 'c-legia')
    expect(legia?.formerNames).toEqual([])
    expect(legia?.stats).toEqual({ players: 2, matches: 1, appearances: 2, goals: 3 })
  })

  it('wg krajów: zawodnicy i mecze bez powtórzeń', () => {
    const groups = groupClubsByCountry(buildClubRows(decodedPlayers, playerClubs, allowAll))
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ name: 'Polska', fifa: 'POL' })
    expect(groups[0].stats).toEqual({ players: 2, matches: 3, appearances: 4, goals: 3 })
    expect(sumClubStats([])).toEqual({ players: 0, matches: 0, appearances: 0, goals: 0 })
  })
})
