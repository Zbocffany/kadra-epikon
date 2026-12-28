import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { decodePlayerClubs, type PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import { buildSquadMatches, groupSquadByPeriod, leagueOf, squadRecord, SQUAD_RECORD_RULES, type SquadMatch } from '@/lib/public/clubs/squad'
import type { PublicPersonTuple } from '@/lib/public/people'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'

// Mecz Polski (gospodarz) z rywalem `opponent` (numer kraju w katalogu).
function match(id: string, date: string, away: number, opponent: number): MatchCatalogTuple {
  return [id, date, null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', null, null, 0, away, 1, 1, 1, null, null, 0, null, null, null, 1, null, null, true, opponent]
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [['k-ger', 'Niemcy', 'GER'], ['k-rfn', 'RFN', 'RFN'], ['k-usr', 'ZSRR', 'USR']],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['Niemcy', 'GER'], ['RFN', 'RFN'], ['ZSRR', 'USR']],
  competitions: [],
  levels: [],
  matches: [match('m0', '1985-05-01', 3, 2), match('m1', '2010-05-01', 1, 0), match('m2', '2008-05-01', 1, 0), match('m3', '1981-05-01', 2, 1)],
}
const matches = decodeMatchCatalog(catalog)
const allowed = new Uint8Array(matches.length).fill(1)

function person(id: string, lastName: string): PublicPersonTuple {
  return [id, null, lastName, null, '1980-01-01', null, 0, 0, [0], [], 1, 1]
}
const POLAND = 8
const PLAYED = 4
const START = 1
const GK = 1 << 5
const ATT = 4 << 5

// Polska: 2010 — Alfa (Legia, bramkarz), Beta (Legia, napastnik, 2 gole), Gamma (Bayern, z ławki), Delta (bez klubu);
// 2008 — Alfa (Legia), Gamma (Bayern); 1981 — Alfa (Köln, w 1981 r. RFN).
const polandPlayers: PlayersDataset = {
  version: 1,
  countries: [['Polska', 'POL']],
  people: [person('p-a', 'Alfa'), person('p-b', 'Beta'), person('p-c', 'Gamma'), person('p-d', 'Delta')],
  facts: [
    [1, 1, 1, POLAND | PLAYED | START | ATT, 2, 0, 0, 0, 90, 0],
    [0, 1, 1, POLAND | PLAYED | START | GK, 0, 0, 0, 0, 90, 0],
    [2, 1, 1, POLAND | PLAYED, 0, 0, 0, 0, 30, 0],
    [3, 1, 1, POLAND | PLAYED | START, 0, 0, 0, 0, 90, 0],
    [0, 2, 1, POLAND | PLAYED | START | GK, 0, 0, 0, 0, 90, 0],
    [2, 2, 1, POLAND | PLAYED | START, 1, 0, 0, 0, 90, 0],
    [0, 3, 1, POLAND | PLAYED | START, 0, 0, 0, 0, 90, 0],
  ],
}

const polandClubs: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-legia', 'Legia Warszawa', 'POL', 'Polska'],
    ['c-bayern', 'Bayern Monachium', 'GER', 'Niemcy'],
    [UNKNOWN_CLUB_ID, 'Brak klubu', null, null],
    ['c-koln', '1. FC Köln', 'GER', 'Niemcy'],
  ],
  periods: [],
  countries: [[3, 'RFN', 'RFN', '1949-09-21', '1990-10-02']],
  people: ['p-a', 'p-b', 'p-c', 'p-d'],
  facts: [[1, 1, 0], [0, 1, 0], [2, 1, 1], [3, 1, 2], [0, 2, 0], [2, 2, 1], [0, 3, 3]],
}

// Rywale 1985 (ZSRR): Iks — Dynamo Kijów (w 1985 r. ZSRR), Igrek — Rapid Wiedeń; 2010 (Niemcy): Zet — Lech Poznań;
// 1981 (RFN): Wu — bez klubu w danych.
const rivalPlayers: PlayersDataset = {
  version: 1,
  countries: [],
  people: [person('r-x', 'Iks'), person('r-y', 'Igrek'), person('r-z', 'Zet'), person('r-w', 'Wu')],
  facts: [
    [0, 0, 2, PLAYED | START, 0, 0, 0, 0, 90, 0],
    [1, 0, 2, PLAYED | START, 1, 0, 0, 0, 90, 0],
    [2, 1, 2, PLAYED | START, 0, 0, 0, 0, 90, 0],
    [3, 3, 2, PLAYED | START, 0, 0, 0, 0, 90, 0],
  ],
}

const rivalClubs: PlayerClubsDataset = {
  version: 1,
  clubs: [
    ['c-dynamo', 'Dynamo Kijów', 'UKR', 'Ukraina'],
    ['c-rapid', 'Rapid Wiedeń', 'AUT', 'Austria'],
    ['c-lech', 'Lech Poznań', 'POL', 'Polska'],
  ],
  periods: [],
  countries: [[0, 'USR', 'ZSRR', '1922-12-30', '1991-08-23']],
  people: ['r-x', 'r-y', 'r-z'],
  facts: [[0, 0, 0], [1, 0, 1], [2, 1, 2]],
}

function squadOf(players: PlayersDataset, clubs: PlayerClubsDataset): SquadMatch[] {
  return buildSquadMatches(matches, decodePlayers(players, matches), decodePlayerClubs(clubs), allowed)
}

describe('Kluby → Skład: mecz', () => {
  const poland = squadOf(polandPlayers, polandClubs)
  const of = (id: string) => poland.find((entry) => entry.match.id === id)!

  it('liczy zawodników na boisku, kluby, 1. skład i kraje klubów (bez „Brak klubu”)', () => {
    const entry = of('m1')
    expect(entry.onPitch).toBe(4)
    expect(entry.noClub).toBe(1)
    expect(entry.clubs).toBe(2)
    expect(entry.starterClubs).toBe(1)
    expect(entry.countries).toBe(2)
    expect(entry.starterCountries).toBe(1)
    expect(entry.startTop3).toBe(2)
    expect(entry.polish).toBe(2)
    expect(entry.foreign).toBe(1)
  })

  it('układa kluby od największej liczby zawodników, a zawodników — 1. skład od bramkarza, potem z ławki', () => {
    const entry = of('m1')
    expect(entry.squad.map((club) => club.club.name)).toEqual(['Legia Warszawa', 'Bayern Monachium'])
    expect(entry.squad[0].players.map((item) => item.player.last_name)).toEqual(['Alfa', 'Beta'])
    expect(entry.top).toMatchObject({ value: 2 })
    expect(entry.top.clubs.map((club) => club.club.name)).toEqual(['Legia Warszawa'])
    expect(entry.topGoals.value).toBe(2)
    expect(entry.topStart.value).toBe(2)
  })

  it('remis „z jednego klubu” — oba kluby', () => {
    const entry = of('m2')
    expect(entry.top.value).toBe(1)
    expect(entry.top.clubs).toHaveLength(2)
  })

  it('ligi: kraj klubu w dniu meczu, RFN razem z Niemcami', () => {
    expect(of('m1').leagues).toMatchObject({ POL: 2, GER: 1, other: 0 })
    expect(of('m3').leagues.GER).toBe(1)
    expect(leagueOf({ fifa: 'RFN', name: 'RFN' })).toBe('GER')
    expect(leagueOf({ fifa: 'NRD', name: 'NRD' })).toBe('other')
    expect(leagueOf({ fifa: 'USR', name: 'ZSRR' })).toBe('other')
  })

  it('pomija mecze wyłączone filtrami', () => {
    const only2008 = new Uint8Array(matches.length)
    only2008[matches.find((item) => item.id === 'm2')!.idx] = 1
    const list = buildSquadMatches(matches, decodePlayers(polandPlayers, matches), decodePlayerClubs(polandClubs), only2008)
    expect(list.map((entry) => entry.match.id)).toEqual(['m2'])
  })
})

describe('Kluby → Skład: rywale', () => {
  const rivals = squadOf(rivalPlayers, rivalClubs)
  const of = (id: string) => rivals.find((entry) => entry.match.id === id)!

  it('spoza kraju: kraj klubu w dniu meczu inny niż kraj rywala (Dynamo Kijów w 1985 r. — ZSRR, klub własny)', () => {
    const entry = of('m0')
    expect(entry.outside).toBe(1)
    expect(entry.squad.find((club) => club.club.name === 'Dynamo Kijów')?.own).toBe(true)
    expect(entry.squad.find((club) => club.club.name === 'Rapid Wiedeń')?.own).toBe(false)
  })

  it('pomija mecz, w którym żaden zawodnik nie ma klubu w danych', () => {
    expect(rivals.map((entry) => entry.match.id).sort()).toEqual(['m0', 'm1'])
  })

  it('zawodnicy rywala z polskich klubów', () => {
    const entry = of('m1')
    expect(entry.polish).toBe(1)
    expect(entry.outside).toBe(1)
  })
})

describe('Kluby → Skład: lata, dekady i rekordy', () => {
  const poland = squadOf(polandPlayers, polandClubs)

  it('sumy okresu i mecz z najwięcej zawodnikami jednego klubu', () => {
    const decades = groupSquadByPeriod(poland, 'decade')
    const recent = decades.find((group) => group.start === 2001)!
    expect(recent.entries.map((entry) => entry.match.id)).toEqual(['m1', 'm2'])
    expect(recent.sums).toMatchObject({ clubs: 4, polish: 3, foreign: 2, starterClubs: 3, starterCountries: 3, topStart: 3, startTop3: 4 })
    expect(recent.best.match.id).toBe('m1')
    expect(recent.leagues).toMatchObject({ POL: 3, GER: 2 })
  })

  it('rekord meczu: najnowszy przy remisie, reszta w „+N”', () => {
    const result = squadRecord(poland, SQUAD_RECORD_RULES.mostClubs)
    expect(result.value).toBe(2)
    expect(result.match?.match.id).toBe('m1')
    expect(result.ties.map((entry) => entry.match.id)).toEqual(['m2'])
    const fewest = squadRecord(poland, SQUAD_RECORD_RULES.fewestClubs)
    expect(fewest.value).toBe(1)
    expect(fewest.match?.match.id).toBe('m3')
  })

  it('rekord liczby meczów: pierwszy albo ostatni taki mecz', () => {
    const noPolish = squadRecord(poland, SQUAD_RECORD_RULES.pitchNoPolish)
    expect(noPolish.value).toBe(1)
    expect(noPolish.match?.match.id).toBe('m3')
    const noForeign = squadRecord(poland, SQUAD_RECORD_RULES.noForeign)
    expect(noForeign.value).toBe(0)
    expect(noForeign.match).toBeNull()
  })

  it('rozwinięcie rekordu: 10 meczów, więcej przy ex aequo na 10. miejscu', () => {
    const base = poland[0]
    const many = Array.from({ length: 12 }, (_, index) => ({ ...base, match: { ...base.match, idx: 100 + index, date: `2000-01-${String(index + 1).padStart(2, '0')}` }, clubs: index < 9 ? 10 - index : 1 }))
    const result = squadRecord(many, SQUAD_RECORD_RULES.mostClubs)
    expect(result.value).toBe(10)
    expect(result.list).toHaveLength(12)
  })
})
