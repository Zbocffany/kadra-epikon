import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import {
  buildClubRows,
  clubAppearanceYears,
  clubCountryOn,
  clubLocationOn,
  decodePlayerClubs,
  foreignShare,
  groupClubsByCountry,
  groupClubsByPeriod,
  narrowClubPeriodGroup,
  sumClubStats,
  type PlayerClubsDataset,
} from '@/lib/public/clubs/clubs'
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
  matches: [match('m0', '1955-05-01'), match('m1', '2010-05-01'), match('m2', '2012-05-01'), match('m3', '1930-05-01')],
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
  people: [person('p-a', 'Alfa'), person('p-b', 'Beta'), person('p-c', 'Gamma'), person('p-d', 'Delta')],
  facts: [
    // Alfa: Legia w 1955 (CWKS) i 2010, gol w 2010; w 2012 Lech.
    [0, 0, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 1, 1, PLAYED, 1, 0, 0, 0, 90, 0],
    [0, 2, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Beta: Legia 2010, dwa gole i asysta.
    [1, 1, 1, PLAYED, 2, 1, 0, 0, 90, 0],
    // Gamma: na ławce (Legia) — bez występu.
    [2, 1, 1, BENCH, 0, 0, 0, 0, 0, 0],
    // Delta: Pogoń Lwów w 1930 (gol), Borussia w 2012 (asysta).
    [3, 3, 1, PLAYED, 1, 0, 0, 0, 90, 0],
    [3, 2, 1, PLAYED, 0, 1, 0, 0, 90, 0],
  ],
}

const clubsDataset: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-legia', 'Legia Warszawa', 'POL', 'Polska', 'Warszawa', 'Mazowieckie'],
    ['c-lech', 'Lech Poznań', 'POL', 'Polska'],
    ['c-bvb', 'Borussia Dortmund', 'GER', 'Niemcy', 'Dortmund', null],
    ['c-pogon', 'Pogoń Lwów', 'UKR', 'Ukraina', 'Lwów', null],
    ['c-none', 'Brak klubu', null, null],
  ],
  periods: [[0, 'CWKS Warszawa', '1950-05-01', '1957-01-25']],
  countries: [
    [3, 'POL', 'Polska', null, '1939-09-16'],
    [3, 'USR', 'ZSRR', '1939-09-17', '1991-08-23'],
    [3, 'UKR', 'Ukraina', '1991-08-24', null],
  ],
  people: ['p-a', 'p-b', 'p-c', 'p-d'],
  facts: [[0, 0, 0], [0, 1, 0], [0, 2, 1], [1, 1, 0], [2, 1, 0], [3, 3, 3], [3, 2, 2]],
}

const decodedPlayers = decodePlayers(players, matches)
const playerClubs = decodePlayerClubs(clubsDataset)
const allowAll = new Uint8Array(matches.length).fill(1)
const club = (id: string) => playerClubs.clubs.find((candidate) => candidate.id === id)!

describe('karta Kluby', () => {
  it('klub zawodnika w meczu z dawnymi nazwami do wyszukiwania, miastem i województwem', () => {
    expect(playerClubs.clubOf('p-a', 0)?.name).toBe('Legia Warszawa')
    expect(playerClubs.clubOf('p-a', 2)?.name).toBe('Lech Poznań')
    expect(playerClubs.clubOf('p-x', 0)).toBeNull()
    expect(playerClubs.clubs[0].searchNames).toEqual(['Legia Warszawa', 'CWKS Warszawa'])
    expect(playerClubs.clubs[0]).toMatchObject({ cityName: 'Warszawa', voivodeship: 'Mazowieckie' })
    // Zbiór sprzed migracji 104 — bez miasta.
    expect(playerClubs.clubs[1]).toMatchObject({ cityName: null, voivodeship: null })
  })

  it('kraj klubu w dniu meczu: historia miasta, poza nią obecny kraj', () => {
    expect(clubCountryOn(club('c-pogon'), '1930-05-01')).toEqual({ fifa: 'POL', name: 'Polska' })
    expect(clubCountryOn(club('c-pogon'), '1939-09-17')).toEqual({ fifa: 'USR', name: 'ZSRR' })
    expect(clubCountryOn(club('c-pogon'), '2020-01-01')).toEqual({ fifa: 'UKR', name: 'Ukraina' })
    expect(clubLocationOn(club('c-pogon'), '1930-05-01')).toBe('polish')
    expect(clubLocationOn(club('c-pogon'), '1960-05-01')).toBe('foreign')
    expect(clubLocationOn(club('c-legia'), '1955-05-01')).toBe('polish')
    expect(clubLocationOn(club('c-bvb'), '2012-05-01')).toBe('foreign')
    expect(clubLocationOn(club('c-none'), '2012-05-01')).toBeNull()
  })

  it('zawodnicy, mecze, występy, gole i asysty tylko z rozegranych występów; dawna nazwa i okres z meczów na liście', () => {
    const rows = buildClubRows(decodedPlayers, playerClubs, allowAll)
    const legia = rows.find((row) => row.club.id === 'c-legia')
    expect(legia?.stats).toEqual({ players: 2, matches: 2, appearances: 3, goals: 3, assists: 1 })
    expect(legia?.formerNames).toEqual(['CWKS Warszawa'])
    expect(legia?.formerNameYears).toEqual([{ name: 'CWKS Warszawa', fromYear: 1955, toYear: 1955 }])
    expect([legia?.first.id, legia?.last.id]).toEqual(['m0', 'm1'])
    expect(legia?.players.map((entry) => [entry.player.last_name, entry.appearances, entry.goals, entry.assists, entry.first.year, entry.last.year])).toEqual([
      ['Alfa', 2, 1, 0, 1955, 2010],
      ['Beta', 1, 2, 1, 2010, 2010],
    ])
    expect(rows.find((row) => row.club.id === 'c-lech')?.stats).toEqual({ players: 1, matches: 1, appearances: 1, goals: 0, assists: 0 })
    expect(rows.find((row) => row.club.id === 'c-bvb')).toMatchObject({ polishAppearances: 0, foreignAppearances: 1 })
    expect(rows.find((row) => row.club.id === 'c-pogon')).toMatchObject({ polishAppearances: 1, foreignAppearances: 0, otherCountries: [{ name: 'Polska', fromYear: 1930, toYear: 1930 }] })
    expect(legia?.otherCountries).toEqual([])
  })

  it('filtry meczów: bez meczu z 1955 nie ma dawnej nazwy', () => {
    const allowed = new Uint8Array(matches.length).fill(1)
    allowed[0] = 0
    const legia = buildClubRows(decodedPlayers, playerClubs, allowed).find((row) => row.club.id === 'c-legia')
    expect(legia?.formerNames).toEqual([])
    expect(legia?.stats).toEqual({ players: 2, matches: 1, appearances: 2, goals: 3, assists: 1 })
  })

  it('Polskie / Zagraniczne: kraj klubu w dniu meczu (Pogoń Lwów w 1930 r. — polska)', () => {
    const ids = (location: 'polish' | 'foreign') => buildClubRows(decodedPlayers, playerClubs, allowAll, location).map((row) => row.club.id).sort()
    expect(ids('polish')).toEqual(['c-lech', 'c-legia', 'c-pogon'])
    expect(ids('foreign')).toEqual(['c-bvb'])
  })

  it('wg krajów: zawodnicy i mecze bez powtórzeń', () => {
    const groups = groupClubsByCountry(buildClubRows(decodedPlayers, playerClubs, allowAll))
    expect(groups.map((group) => group.name).sort()).toEqual(['Niemcy', 'Polska', 'Ukraina'])
    const poland = groups.find((group) => group.fifa === 'POL')
    expect(poland?.stats).toEqual({ players: 2, matches: 3, appearances: 4, goals: 3, assists: 1 })
    expect([poland?.first.year, poland?.last.year]).toEqual([1955, 2012])
    expect(poland?.otherCountryClubs).toEqual([])
    // Dzisiejsze granice: Pogoń Lwów pod Ukrainą, z informacją, że w dniu meczu była w Polsce.
    expect(groups.find((group) => group.fifa === 'UKR')?.otherCountryClubs).toEqual([{ club: 'Pogoń Lwów', name: 'Polska', fromYear: 1930, toYear: 1930 }])
    expect(sumClubStats([])).toEqual({ players: 0, matches: 0, appearances: 0, goals: 0, assists: 0 })
  })

  it('wg lat i dekad: kluby z występami z okresu, udział klubów zagranicznych', () => {
    const years = groupClubsByPeriod(decodedPlayers, playerClubs, allowAll, 'year')
    expect(years.map((group) => group.label)).toEqual(['2012', '2010', '1955', '1930'])
    const y2012 = years[0]
    expect(y2012.rows.map((row) => row.club.id).sort()).toEqual(['c-bvb', 'c-lech'])
    expect(y2012).toMatchObject({ polishAppearances: 1, foreignAppearances: 1, foreignClubs: 1 })
    expect(y2012.stats).toEqual({ players: 2, matches: 1, appearances: 2, goals: 0, assists: 1 })
    expect(new Set(years.flatMap((group) => group.rows.map((row) => row.key))).size).toBe(years.reduce((sum, group) => sum + group.rows.length, 0))

    const decades = groupClubsByPeriod(decodedPlayers, playerClubs, allowAll, 'decade')
    expect(decades.map((group) => group.label)).toEqual(['2011–2020', '2001–2010', '1951–1960', '1921–1930'])
    expect(decades[3]).toMatchObject({ start: 1921, polishAppearances: 1, foreignAppearances: 0 })

    const lechOnly = narrowClubPeriodGroup(y2012, (row) => row.club.id === 'c-lech')
    expect(lechOnly).toMatchObject({ key: 'year:2012', foreignAppearances: 0, foreignClubs: 0 })
    expect(lechOnly?.stats.players).toBe(1)
    expect(narrowClubPeriodGroup(y2012, () => false)).toBeNull()
    expect(narrowClubPeriodGroup(y2012, () => true)).toBe(y2012)

    expect(foreignShare(1, 1)).toBe(0.5)
    expect(foreignShare(0, 0)).toBeNull()
  })

  it('lata wszystkich występów w klubie (kolor dekady) — bez filtrów i bez ławki', () => {
    const years = clubAppearanceYears(decodedPlayers, playerClubs)
    expect(years.get('c-legia')?.sort()).toEqual([1955, 2010, 2010])
    expect(years.get('c-pogon')).toEqual([1930])
  })
})
