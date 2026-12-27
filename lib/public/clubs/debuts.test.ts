import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { decodePlayerClubs, type PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import {
  averageAgeDays,
  buildClubDebuts,
  buildClubFirsts,
  buildDebutRows,
  debutForeignShare,
  groupDebutsByCountry,
  groupDebutsByPeriod,
  narrowDebutPeriod,
} from '@/lib/public/clubs/debuts'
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

function person(id: string, lastName: string, birth: string): PublicPersonTuple {
  return [id, null, lastName, null, birth, null, 0, 0, [0], [], 1, 1]
}
const PLAYED = 4 | 8
const BENCH = 8

const players: PlayersDataset = {
  version: 1,
  countries: [['Polska', 'POL']],
  people: [person('p-a', 'Alfa', '1930-05-01'), person('p-b', 'Beta', '1990-05-01'), person('p-c', 'Gamma', '1990-05-01'), person('p-d', 'Delta', '1910-05-01')],
  facts: [
    // Alfa: debiut w Legii (CWKS) w 1955, potem Legia 2010 i Lech 2012 (gol w 2010).
    [0, 0, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    [0, 1, 1, PLAYED, 1, 0, 0, 0, 90, 0],
    [0, 2, 1, PLAYED, 0, 0, 0, 0, 90, 0],
    // Beta: debiut w Legii w 2010 z dwoma golami.
    [1, 1, 1, PLAYED, 2, 1, 0, 0, 90, 0],
    // Gamma: tylko ławka — bez debiutu.
    [2, 1, 1, BENCH, 0, 0, 0, 0, 0, 0],
    // Delta: debiut w Pogoni Lwów w 1930 (gol), potem Borussia w 2012.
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
    [3, 'UKR', 'Ukraina', '1991-08-24', null],
  ],
  people: ['p-a', 'p-b', 'p-c', 'p-d'],
  facts: [[0, 0, 0], [0, 1, 0], [0, 2, 1], [1, 1, 0], [2, 1, 0], [3, 3, 3], [3, 2, 2]],
}

const decodedPlayers = decodePlayers(players, matches)
const playerClubs = decodePlayerClubs(clubsDataset)
const debuts = buildClubDebuts(decodedPlayers, playerClubs)

describe('Kluby → Debiuty', () => {
  it('debiut = pierwszy zagrany mecz; klub, nazwa i kraj z dnia debiutu; dorobek z całej kariery', () => {
    expect(debuts.map((debut) => [debut.player.last_name, debut.match.id, debut.club.id, debut.nameThen, debut.location, debut.goals, debut.caps, debut.careerGoals])).toEqual([
      ['Beta', 'm1', 'c-legia', 'Legia Warszawa', 'polish', 2, 1, 2],
      ['Alfa', 'm0', 'c-legia', 'CWKS Warszawa', 'polish', 0, 3, 1],
      ['Delta', 'm3', 'c-pogon', 'Pogoń Lwów', 'polish', 1, 2, 1],
    ])
    expect(debuts[0].ageDays).toBe(7305)
  })

  it('wiersze klubów: debiutanci od najnowszego, dawna nazwa i inny kraj z dnia debiutu, średni wiek z sum', () => {
    const rows = buildDebutRows(debuts)
    expect(rows.map((row) => [row.club.id, row.stats.debutants, row.stats.goals, row.stats.caps, row.first.id, row.last.id])).toEqual([
      ['c-legia', 2, 2, 4, 'm0', 'm1'],
      ['c-pogon', 1, 1, 2, 'm3', 'm3'],
    ])
    const legia = rows[0]
    expect(legia.debuts.map((debut) => debut.player.last_name)).toEqual(['Beta', 'Alfa'])
    expect(legia.formerNameYears).toEqual([{ name: 'CWKS Warszawa', fromYear: 1955, toYear: 1955 }])
    expect(averageAgeDays(legia.stats)).toBe((7305 + 9131) / 2)
    expect(rows[1].otherCountries).toEqual([{ name: 'Polska', fromYear: 1930, toYear: 1930 }])
    expect(debutForeignShare(legia.stats)).toBe(0)
  })

  it('Wg krajów (obecny kraj, w dymku kraj z dnia debiutu) i Wg dekad', () => {
    const countries = groupDebutsByCountry(buildDebutRows(debuts))
    expect(countries.map((group) => [group.key, group.stats.debutants, group.rows.length])).toEqual([['POL', 2, 1], ['UKR', 1, 1]])
    expect(countries[1].otherCountryClubs).toEqual([{ club: 'Pogoń Lwów', name: 'Polska', fromYear: 1930, toYear: 1930 }])
    const decades = groupDebutsByPeriod(debuts, 'decade')
    expect(decades.map((group) => [group.label, group.stats.debutants, group.rows[0].key])).toEqual([
      ['2001–2010', 1, '2001:c-legia'],
      ['1951–1960', 1, '1951:c-legia'],
      ['1921–1930', 1, '1921:c-pogon'],
    ])
    expect(narrowDebutPeriod(decades[0], () => false)).toBeNull()
  })

  it('pierwszy reprezentant: pierwszy występ jako gracz klubu (także już reprezentant), który mecz w kadrze, bez „Brak klubu”', () => {
    const firsts = buildClubFirsts(decodedPlayers, playerClubs)
    expect(firsts.map((first) => [first.club.id, first.first.player.last_name, first.first.match.id, first.first.capNumber, first.players, first.location])).toEqual([
      ['c-bvb', 'Delta', 'm2', 2, 1, 'foreign'],
      ['c-lech', 'Alfa', 'm2', 3, 1, 'polish'],
      ['c-legia', 'Alfa', 'm0', 1, 2, 'polish'],
      ['c-pogon', 'Delta', 'm3', 1, 1, 'polish'],
    ])
    const legia = firsts.find((first) => first.club.id === 'c-legia')
    expect(legia?.nameThen).toBe('CWKS Warszawa')
    expect(legia?.earliest.map((rep) => rep.player.last_name)).toEqual(['Alfa', 'Beta'])
    expect(legia?.sameMatch).toEqual([])
  })
})
