import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'
import { buildFirstVenueRows, buildVenueRows, groupStadiumsByCity, groupVenuesByCountry, hasVenueAttendance, isVenueStatsMatch, venueAttendance, venueLocationOf } from '@/lib/public/venues/venues'
import { buildBirthEntries, buildBirthplaceRows, decodeBirthplaces, filterBirthEntries, groupBirthplacesByCountry, groupBirthplacesByVoivodeship, type BirthplacesDataset } from '@/lib/public/venues/birthplaces'
import type { PublicPersonTuple } from '@/lib/public/people'

// Kraje: 0 = Polska, 1 = ZSRR, 2 = Rosja; miasta: 0 = Warszawa, 1 = Moskwa; stadiony: 0 = Narodowy, 1 = Łużniki, 2 = Dynamo.
// Drużyny: 0 = Polska, 1 = Rosja.
function match(id: string, date: string, overrides: Partial<Record<number, unknown>> = {}): MatchCatalogTuple {
  const base: MatchCatalogTuple = [id, date, null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', null, null, 0, 1, 1, 2, 1, null, null, 0, 0, 0, 0, 1, 50000, null, true]
  for (const [index, value] of Object.entries(overrides)) (base as unknown[])[Number(index)] = value
  return base
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [['c-pl', 'Polska', 'POL'], ['c-su', 'ZSRR', 'URS'], ['c-ru', 'Rosja', 'RUS']],
  cities: [['city-waw', 'Warszawa'], ['city-mow', 'Moskwa']],
  stadiums: [['st-nar', 'Narodowy'], ['st-luz', 'Łużniki'], ['st-dyn', 'Dynamo']],
  // Format 7 (103) w osobnym teście: krótkie i dawne nazwy stadionów.
  teams: [['Polska', 'POL'], ['Rosja', 'RUS']],
  competitions: [],
  levels: [],
  matches: [
    // 0: Warszawa, Narodowy, 2:1, 50 000 widzów.
    match('m0', '2012-06-08'),
    // 1: Moskwa (ZSRR), Dynamo, Polska na wyjeździe 0:0, bez frekwencji.
    match('m1', '1985-05-01', { 8: 1, 9: 0, 10: 2, 11: 0, 12: 0, 16: 1, 17: 2, 18: 1, 19: 2, 20: null }),
    // 2: Moskwa (Rosja), Łużniki, Rosja – Polska 3:1 (porażka Polski), 70 000 widzów.
    match('m2', '2005-09-07', { 8: 1, 9: 0, 10: 2, 11: 3, 12: 1, 16: 1, 17: 1, 18: 2, 19: 2, 20: 70000 }),
    // 3: walkower — bez miejsca, nie wchodzi do zestawień.
    match('m3', '2022-03-24', { 4: 'WALKOVER', 15: 2, 16: null, 17: null, 18: null }),
    // 4: zaplanowany — nie wchodzi do zestawień.
    match('m4', '2030-01-01', { 3: 'SCHEDULED', 11: null, 12: null, 22: false }),
  ],
}

const matches = decodeMatchCatalog(catalog)
const venueMatches = matches.filter(isVenueStatsMatch)

describe('miejsca meczów', () => {
  it('bierze tylko rozegrane mecze statystyczne bez walkowerów', () => {
    expect(venueMatches.map((m) => m.id)).toEqual(['m0', 'm1', 'm2'])
    expect(matches[0].venueCountryFifa).toBe('POL')
  })

  it('miasta: bilans Polski, okres, średnia frekwencja i kraje z dnia meczu', () => {
    const rows = buildVenueRows(venueMatches, 'cities')
    const moscow = rows.find((row) => row.name === 'Moskwa')
    expect(moscow?.matches.map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(moscow?.stats).toMatchObject({ matches: 2, wins: 0, draws: 1, losses: 1, scored: 1, conceded: 3, attendanceAvg: 70000, fromYear: 1985, toYear: 2005 })
    expect(moscow?.flags).toEqual([{ name: 'ZSRR', fifa: 'URS' }, { name: 'Rosja', fifa: 'RUS' }])
  })

  it('stadiony znają swoje miasto', () => {
    const rows = buildVenueRows(venueMatches, 'stadiums')
    expect(rows.map((row) => [row.name, row.cityName])).toEqual([['Narodowy', 'Warszawa'], ['Dynamo', 'Moskwa'], ['Łużniki', 'Moskwa']])
  })

  it('stadiony: obecna nazwa, krótka i dawne nazwy z meczów na liście (format 7, 103)', () => {
    const withPeriods: MatchCatalogDataset = {
      ...catalog,
      stadiums: [
        ['st-nar', 'Stadion Narodowy im. Kazimierza Górskiego', 'Stadion Narodowy', null],
        ['st-luz', 'Łużniki', null, [['Centralny Stadion im. Lenina', 'Stadion Lenina', null, '1992-07-23', null]]],
        ['st-dyn', 'Dynamo'],
      ],
      matches: [...catalog.matches, match('m5', '1983-10-09', { 8: 1, 9: 0, 10: 2, 16: 1, 17: 1, 18: 1, 19: 2 })],
    }
    const decoded = decodeMatchCatalog(withPeriods)
    expect(decoded[5]).toMatchObject({
      venueStadiumName: 'Centralny Stadion im. Lenina',
      venueStadiumShortName: 'Stadion Lenina',
      venueStadiumCurrentName: 'Łużniki',
      venueStadiumCurrentShortName: 'Łużniki',
    })
    expect(decoded[2]).toMatchObject({ venueStadiumName: 'Łużniki', venueStadiumShortName: 'Łużniki' })
    const rows = buildVenueRows(decoded.filter(isVenueStatsMatch), 'stadiums')
    expect(rows.map((row) => [row.name, row.shortName, row.formerNames])).toEqual([
      ['Stadion Narodowy im. Kazimierza Górskiego', 'Stadion Narodowy', []],
      ['Dynamo', 'Dynamo', []],
      ['Łużniki', 'Łużniki', ['Centralny Stadion im. Lenina']],
    ])
    const luzniki = rows.find((row) => row.key === 'st-luz')
    expect(luzniki?.history).toEqual([{ name: 'Centralny Stadion im. Lenina', note: null, fromYear: 1983, toYear: 1983 }])
    expect(luzniki?.parts.map((part) => [part.name, part.shortName, part.note, part.stats.matches, part.stats.fromYear])).toEqual([
      ['Centralny Stadion im. Lenina', 'Stadion Lenina', null, 1, 1983],
      ['Łużniki', 'Łużniki', null, 1, 2005],
    ])
    expect(rows.find((row) => row.key === 'st-nar')?.parts).toHaveLength(1)
    expect(buildVenueRows(decoded.filter(isVenueStatsMatch), 'cities').every((row) => row.parts.length === 0 && row.history.length === 0)).toBe(true)
  })

  it('stadiony: stary i nowy obiekt pod tą samą nazwą — dwie części, w historii tylko uwaga (103)', () => {
    const withNote: MatchCatalogDataset = {
      ...catalog,
      stadiums: [['st-nar', 'Narodowy'], ['st-luz', 'Łużniki', null, [['Łużniki', null, null, '2013-01-01', 'stary stadion']]], ['st-dyn', 'Dynamo']],
      matches: [...catalog.matches, match('m5', '2018-06-14', { 8: 1, 9: 0, 10: 2, 16: 1, 17: 1, 18: 2, 19: 2 })],
    }
    const rows = buildVenueRows(decodeMatchCatalog(withNote).filter(isVenueStatsMatch), 'stadiums')
    const luzniki = rows.find((row) => row.key === 'st-luz')
    expect(luzniki?.formerNames).toEqual([])
    expect(luzniki?.history).toEqual([{ name: 'Łużniki', note: 'stary stadion', fromYear: 2005, toYear: 2005 }])
    expect(luzniki?.parts.map((part) => [part.note, part.stats.matches])).toEqual([['stary stadion', 1], [null, 1]])
  })

  it('wg krajów: Moskwa raz pod ZSRR, raz pod Rosją', () => {
    const groups = groupVenuesByCountry(venueMatches, 'cities')
    expect(groups.map((g) => [g.name, g.rows.map((r) => r.name), g.stats.matches])).toEqual([
      ['Polska', ['Warszawa'], 1],
      ['ZSRR', ['Moskwa'], 1],
      ['Rosja', ['Moskwa'], 1],
    ])
  })

  it('Ogólne: Pkt/mecz i liczba stadionów miasta', () => {
    const rows = buildVenueRows(venueMatches, 'cities')
    const moscow = rows.find((row) => row.name === 'Moskwa')
    // Remis i porażka: 1 punkt w 2 meczach.
    expect(moscow?.stats.pointsPerMatch).toBe(0.5)
    expect(moscow?.stadiumCount).toBe(2)
    expect(rows.find((row) => row.name === 'Warszawa')?.stats.pointsPerMatch).toBe(3)
    expect(buildVenueRows(venueMatches, 'stadiums').every((row) => row.stadiumCount === 1)).toBe(true)
  })

  it('Wg miast: stadiony w grupie swojego miasta', () => {
    const groups = groupStadiumsByCity(venueMatches)
    expect(groups.map((g) => [g.name, g.rows.map((r) => r.name).sort(), g.stats.matches, g.flags.map((f) => f.name)])).toEqual([
      ['Warszawa', ['Narodowy'], 1, ['Polska']],
      ['Moskwa', ['Dynamo', 'Łużniki'], 2, ['ZSRR', 'Rosja']],
    ])
  })

  it('Polskie / Zagraniczne: kraj miejsca w dniu meczu', () => {
    expect(venueMatches.map((m) => [m.id, venueLocationOf(m)])).toEqual([['m0', 'polish'], ['m1', 'foreign'], ['m2', 'foreign']])
  })

  it('Frekwencja: mecze z liczbą widzów (0 tylko z polem „bez kibiców”), średnia, rekord, najmniej, razem', () => {
    const withEmpty = decodeMatchCatalog({
      ...catalog,
      matches: [
        match('a', '2010-01-01', { 20: 30000 }),
        match('b', '2012-01-01', { 20: 45001 }),
        match('c', '2014-01-01', { 20: 45001 }),
        match('d', '2021-03-28', { 20: 0 }),
        match('e', '2016-11-14', { 20: null }),
      ],
    })
    expect(withEmpty.filter((m) => hasVenueAttendance(m, false)).map((m) => m.id)).toEqual(['a', 'b', 'c'])
    expect(withEmpty.filter((m) => hasVenueAttendance(m, true)).map((m) => m.id)).toEqual(['a', 'b', 'c', 'd'])
    const counted = venueAttendance(withEmpty.filter((m) => hasVenueAttendance(m, false)))
    // Rekord przy równej liczbie — wcześniejszy mecz; średnia zaokrąglona.
    expect(counted).toMatchObject({ matches: 3, average: 40001, total: 120002 })
    expect([counted.record?.id, counted.lowest?.id]).toEqual(['b', 'a'])
    const all = venueAttendance(withEmpty)
    expect([all.matches, all.lowest?.id]).toEqual([4, 'd'])
    expect(venueAttendance([])).toEqual({ matches: 0, average: null, record: null, lowest: null, total: 0 })
  })

  it('Pierwszy mecz: numer według kolejności pierwszych meczów', () => {
    const rows = buildFirstVenueRows(venueMatches, 'stadiums')
    expect(rows.map((row) => [row.number, row.name, row.first.id])).toEqual([[1, 'Dynamo', 'm1'], [2, 'Łużniki', 'm2'], [3, 'Narodowy', 'm0']])
    const cities = buildFirstVenueRows(venueMatches, 'cities')
    expect(cities.map((row) => [row.number, row.name, row.first.id, row.stats.matches])).toEqual([[1, 'Moskwa', 'm1', 2], [2, 'Warszawa', 'm0', 1]])
  })
})

describe('miasta urodzenia', () => {
  // Kraje osób: 0 = Polska, 1 = Ukraina.
  function person(id: string, lastName: string, birthIdx: number): PublicPersonTuple {
    return [id, null, lastName, null, '1960-01-01', null, birthIdx, birthIdx, [0], [], 1, 1]
  }
  const PLAYED_POLAND = 4 | 8
  const BENCH_POLAND = 8
  const players: PlayersDataset = {
    version: 1,
    countries: [['Polska', 'POL'], ['Ukraina', 'UKR']],
    people: [person('p-a', 'Alfa', 0), person('p-b', 'Beta', 1), person('p-c', 'Gamma', 0)],
    facts: [
      [0, 0, 1, PLAYED_POLAND, 1, 0, 0, 0, 90, 0],
      [0, 2, 2, PLAYED_POLAND, 1, 0, 0, 0, 90, 0],
      [1, 0, 1, PLAYED_POLAND, 0, 0, 0, 0, 90, 0],
      // Gamma tylko na ławce — nie liczy się jako reprezentant z występem.
      [2, 0, 1, BENCH_POLAND, 0, 0, 0, 0, 0, 0],
    ],
  }
  const birthplaces: BirthplacesDataset = {
    version: 1,
    cities: [['city-lwow', 'Lwów'], ['city-waw', 'Warszawa']],
    people: [['p-a', 0], ['p-b', 0], ['p-c', 1]],
  }

  const decodedPlayers = decodePlayers(players, matches)
  const cities = decodeBirthplaces(birthplaces)
  const allowAll = new Uint8Array(matches.length).fill(1)

  it('miasto ze współrzędnymi (format 3, 108); starszy format — bez współrzędnych', () => {
    const withCoords = decodeBirthplaces({ ...birthplaces, cities: [['city-lwow', 'Lwów', null, 'Ukraina', 'UKR', 49.842, 24.0316], ['city-waw', 'Warszawa']] })
    expect(withCoords.get('p-a')).toMatchObject({ name: 'Lwów', countryFifa: 'UKR', lat: 49.842, lon: 24.0316 })
    expect(withCoords.get('p-c')).toMatchObject({ name: 'Warszawa', lat: null, lon: null })
  })

  it('liczy zawodników z występem, występy i gole wg filtrów', () => {
    const rows = buildBirthplaceRows(buildBirthEntries(decodedPlayers, cities, allowAll))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ name: 'Lwów', stats: { players: 2, appearances: 3, goals: 2 } })
    expect(rows[0].flags).toEqual([{ name: 'Polska', fifa: 'POL' }, { name: 'Ukraina', fifa: 'UKR' }])

    const onlyFirst = new Uint8Array(matches.length)
    onlyFirst[0] = 1
    expect(buildBirthplaceRows(buildBirthEntries(decodedPlayers, cities, onlyFirst))[0].stats).toEqual({ players: 2, appearances: 2, goals: 1 })
  })

  it('wg krajów: kraj urodzenia z dnia urodzenia', () => {
    const groups = groupBirthplacesByCountry(buildBirthEntries(decodedPlayers, cities, allowAll))
    expect(groups.map((g) => [g.name, g.stats.players])).toEqual([['Polska', 1], ['Ukraina', 1]])
  })

  it('Urodzeni (2026-12-31): lata gry, Polskie / Zagraniczne („Urodzeni w Polsce”), Wg województw', () => {
    // Delta — Lwów 1930: Polska w dniu urodzenia, dziś Ukraina (Polskie, ale w Wg województw poza dzisiejszą Polską).
    const withDelta = decodePlayers({
      ...players,
      people: [...players.people, ['p-d', null, 'Delta', null, '1930-01-01', null, 0, 1, [0], [], 1, 1]],
      facts: [...players.facts, [3, 1, 1, PLAYED_POLAND, 0, 0, 0, 0, 90, 0]],
    }, matches)
    const regions = decodeBirthplaces({
      ...birthplaces,
      cities: [['city-lwow', 'Lwów', null, 'Ukraina', 'UKR'], ['city-waw', 'Warszawa', 'Mazowieckie']],
      people: [['p-a', 1], ['p-b', 0], ['p-c', 1], ['p-d', 0]],
    })
    const entries = buildBirthEntries(withDelta, regions, allowAll)
    expect(entries.map((e) => [e.player.last_name, e.firstYear, e.lastYear, e.bornInPoland])).toEqual([
      ['Alfa', 2005, 2012, true],
      ['Beta', 2012, 2012, false],
      ['Delta', 1985, 1985, true],
    ])
    expect(buildBirthplaceRows(entries).map((r) => [r.name, r.fromYear, r.toYear])).toEqual([['Warszawa', 2005, 2012], ['Lwów', 1985, 2012]])
    const names = (list: readonly { player: { last_name: string | null } }[]) => list.map((e) => e.player.last_name)
    expect(names(filterBirthEntries(entries, 'polish'))).toEqual(['Alfa', 'Delta'])
    expect(names(filterBirthEntries(entries, 'foreign'))).toEqual(['Beta'])
    expect(filterBirthEntries(entries, null)).toBe(entries)
    // Lwów z Polskimi: ten sam wiersz miasta, tylko Delta.
    expect(buildBirthplaceRows(filterBirthEntries(entries, 'polish')).map((r) => [r.name, r.stats.players])).toEqual([['Warszawa', 1], ['Lwów', 1]])
    const groups = groupBirthplacesByVoivodeship(entries)
    expect(groups.map((g) => [g.key, g.name, g.stats.players, g.rows.length])).toEqual([['mazowieckie', 'Mazowieckie', 1, 1], ['abroad', 'Poza dzisiejszą Polską', 2, 1]])
  })
})
