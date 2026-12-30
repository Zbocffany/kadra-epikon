import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodeMatchCatalog, outcomeForSide, scoreTooltip, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { polandGlobalStats, polandOutcome, polandResultStats } from '@/lib/public/matches/stats'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import {
  activeMatchFilters,
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  teamNameFor,
  venueTypeFor,
  withoutDisabled,
  writeMatchFilters,
} from '@/lib/public/filters/matchFilters'
import { decodePlayers, type PlayersDataset } from '@/lib/public/players/players'

// Katalog: Polska (team 0) z Niemcami (team 1) i Francją (team 2).
// Kraje miejsc: 0 = Polska, 1 = Niemcy, 2 = Portugalia; miasta: 0 = Warszawa, 1 = Berlin, 2 = Lizbona.
function tuple(overrides: Partial<Record<number, unknown>>): MatchCatalogTuple {
  const base: MatchCatalogTuple = [
    'm', '2020-01-01', '18:00:00', 'FINISHED', 'REGULAR_TIME', 'VERIFIED', 0, null, 0, 1,
    1, 2, 1, null, null, 0, 0, 0, 0, 1, null, 'Jan Trener', true,
  ]
  for (const [index, value] of Object.entries(overrides)) (base as unknown[])[Number(index)] = value
  return base
}

const catalog: MatchCatalogDataset = {
  version: 7,
  countries: [['c-pl', 'Polska'], ['c-de', 'Niemcy'], ['c-pt', 'Portugalia']],
  cities: [['city-waw', 'Warszawa'], ['city-ber', 'Berlin'], ['city-lis', 'Lizbona']],
  stadiums: [['st-nar', 'Narodowy'], ['st-oly', 'Olympiastadion']],
  teams: [['Polska', 'POL'], ['Niemcy', 'GER'], ['Francja', 'FRA']],
  competitions: ['Towarzyski', 'Mistrzostwa Europy'],
  levels: ['Eliminacje', 'Faza grupowa'],
  matches: [
    // 0: Polska – Niemcy 2:1 w Warszawie (dom Polski), towarzyski, 2020.
    tuple({ 0: 'm0' }),
    // 1: Niemcy – Polska 0:0 w Berlinie (wyjazd Polski), ME eliminacje, 2016, karne 4:5.
    tuple({ 0: 'm1', 1: '2016-06-01', 4: 'PENALTIES', 6: 1, 7: 0, 8: 1, 9: 0, 10: 2, 11: 0, 12: 0, 13: 4, 14: 5, 16: 1, 17: 1, 18: 1, 19: 2 }),
    // 2: Polska – Francja walkower dla Francji, 1999 (bez miejsca).
    tuple({ 0: 'm2', 1: '1999-05-05', 4: 'WALKOVER', 9: 2, 15: 2, 16: null, 17: null, 18: null, 19: 0 }),
    // 3: Francja – Polska w Lizbonie (neutralny), ME faza grupowa, zaplanowany.
    tuple({ 0: 'm3', 1: '2030-06-10', 3: 'SCHEDULED', 4: null, 6: 1, 7: 1, 8: 2, 9: 0, 10: 2, 11: null, 12: null, 16: 2, 17: null, 18: 2, 19: 3, 22: false }),
  ],
}

describe('decodeMatchCatalog', () => {
  const matches = decodeMatchCatalog(catalog)

  it('rozwija słowniki i liczy wynik jak lista meczów', () => {
    expect(matches[0]).toMatchObject({ idx: 0, id: 'm0', year: 2020, homeTeamName: 'Polska', awayFifa: 'GER', finalScore: '2:1', shootoutScore: null })
    expect(matches[0]).toMatchObject({ venueCountryName: 'Polska', venueCityName: 'Warszawa', venueStadiumName: 'Narodowy', polandVenue: 'HOME', competitionKey: 'FRIENDLY' })
    expect(matches[1]).toMatchObject({ finalScore: '0:0', shootoutScore: '4:5', competitionKey: 'EURO', stageKey: 'QUALIFIERS', polandSide: 2, polandVenue: 'AWAY' })
    expect(matches[2]).toMatchObject({ finalScore: '0:3', walkoverWinnerSide: 2, polandVenue: null })
    expect(matches[3]).toMatchObject({ finalScore: null, status: 'SCHEDULED', isStatsMatch: false, polandVenue: 'NEUTRAL' })
  })

  it('zapamiętuje wynik dekodowania dla tego samego zbioru', () => {
    expect(decodeMatchCatalog(catalog)).toBe(matches)
  })

  it('miasto z województwem i dzisiejszym krajem (format 4, 086); starszy format — kraj z dnia meczu', () => {
    // Berlin w meczu z NRD w nazwie kraju (indeks 3), dziś Niemcy (indeks 1).
    const withRegions: MatchCatalogDataset = {
      ...catalog,
      countries: [...catalog.countries, ['c-ddr', 'NRD']],
      cities: [['city-waw', 'Warszawa', 'Mazowieckie', 0], ['city-ber', 'Berlin', null, 1], ['city-lis', 'Lizbona', null, 2]],
      matches: [catalog.matches[0], tuple({ 0: 'm1', 1: '1974-06-01', 8: 1, 9: 0, 10: 2, 16: 1, 18: 3, 19: 2 })],
    }
    const [home, away] = decodeMatchCatalog(withRegions)
    expect(home).toMatchObject({ venueVoivodeship: 'Mazowieckie', venueTodayCountryName: 'Polska' })
    expect(away).toMatchObject({ venueCountryName: 'NRD', venueVoivodeship: null, venueTodayCountryName: 'Niemcy' })
    expect(matches[1]).toMatchObject({ venueVoivodeship: null, venueTodayCountryName: 'Niemcy' })
  })

  it('współrzędne miasta meczu (format 8, 108); starszy format — bez współrzędnych', () => {
    const withCoords: MatchCatalogDataset = {
      ...catalog,
      cities: [['city-waw', 'Warszawa', 'Mazowieckie', 0, 52.23, 21.0111], ['city-ber', 'Berlin', null, 1, null, null]],
      matches: [catalog.matches[0], catalog.matches[1]],
    }
    const [home, away] = decodeMatchCatalog(withCoords)
    expect(home).toMatchObject({ venueCityName: 'Warszawa', venueCityLat: 52.23, venueCityLon: 21.0111 })
    expect(away).toMatchObject({ venueCityName: 'Berlin', venueCityLat: null, venueCityLon: null })
    expect(matches[0]).toMatchObject({ venueCityLat: null, venueCityLon: null })
  })

  it('minuta przerwania meczu (format 5, 098); starszy format — mecz rozegrany do końca; dymek wyniku', () => {
    // Malta – Polska 0:2 (1980): przerwany w 77. minucie, zaliczono wynik z boiska.
    const abandoned = tuple({ 0: 'm-mlt', 1: '1980-12-07', 11: 0, 12: 2 })
    abandoned[23] = null
    abandoned[24] = null
    abandoned[25] = null
    abandoned[26] = 77
    const [malta] = decodeMatchCatalog({ ...catalog, matches: [abandoned] })
    expect(malta).toMatchObject({ abandonedMinute: 77, finalScore: '0:2' })
    expect(scoreTooltip(malta)).toBe('Mecz przerwany w 77. minucie, zaliczono wynik z boiska')
    expect(matches[0].abandonedMinute).toBeNull()
    expect([scoreTooltip(matches[0]), scoreTooltip(matches[1]), scoreTooltip(matches[2])]).toEqual([undefined, 'Karne 4:5', 'Mecz zakończony walkowerem'])
  })

  it('rok edycji (format 6, 101); starszy format — mecz bez edycji', () => {
    const euro = tuple({ 0: 'm-euro', 1: '2021-06-14' })
    euro[23] = null
    euro[24] = null
    euro[25] = null
    euro[26] = null
    euro[27] = 2020
    const [match] = decodeMatchCatalog({ ...catalog, matches: [euro] })
    expect(match.editionYear).toBe(2020)
    expect(matches[0].editionYear).toBeNull()
  })

  it('liczy wynik z perspektywy strony (karne = remis)', () => {
    expect(outcomeForSide(matches[0], 1)).toBe('W')
    expect(outcomeForSide(matches[0], 2)).toBe('L')
    expect(outcomeForSide(matches[1], 2)).toBe('D')
    expect(outcomeForSide(matches[3], 2)).toBeNull()
  })

  it('bilans Polski: belka bez walkowerów, nagłówek tylko z rozegranych meczów statystycznych', () => {
    expect(polandResultStats(matches.slice(0, 3))).toEqual({ totalMatches: 2, wins: 1, draws: 1, losses: 0, goalsScored: 2, goalsConceded: 1 })
    expect(polandGlobalStats(matches)).toEqual({ totalMatches: 2, wins: 1, draws: 1, losses: 0, goalsScored: 2, goalsConceded: 1 })
    expect(polandOutcome(matches[2])).toBe('LOSS')
    expect(polandOutcome(matches[3])).toBeNull()
  })
})

describe('dekady', () => {
  it('liczy dekady jak karta Mecze (2021–2030, 2011–2020)', () => {
    expect(decadeStartForYear(2030)).toBe(2021)
    expect(decadeStartForYear(2021)).toBe(2021)
    expect(decadeStartForYear(2020)).toBe(2011)
    expect(decadeStartForYear(1991)).toBe(1991)
  })
})

describe('filtry meczów', () => {
  const matches = decodeMatchCatalog(catalog)

  it('dom / wyjazd i reprezentacja zależą od perspektywy', () => {
    expect(venueTypeFor(matches[1], 'poland')).toBe('AWAY')
    expect(venueTypeFor(matches[1], 'opponent')).toBe('HOME')
    expect(venueTypeFor(matches[3], 'opponent')).toBe('NEUTRAL')
    expect(teamNameFor(matches[1], 'poland')).toBe('Polska')
    expect(teamNameFor(matches[1], 'opponent')).toBe('Niemcy')
  })

  it('liczy dozwolone mecze raz na mecz', () => {
    const ids = (allowed: Uint8Array) => matches.filter((m) => allowed[m.idx] === 1).map((m) => m.id)
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, venue: ['HOME'] }, 'poland'))).toEqual(['m0'])
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, venue: ['HOME'] }, 'opponent'))).toEqual(['m1'])
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, comp: ['EURO'], stage: ['QUALIFIERS'] }, 'poland'))).toEqual(['m1'])
    // Towarzyskie nie mają etapów — przy filtrze etapu odpadają.
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, comp: ['FRIENDLY'], stage: ['TOURNAMENT'] }, 'poland'))).toEqual([])
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, from: '2016', to: '2020' }, 'poland'))).toEqual(['m0', 'm1'])
  })

  it('kaskada miejsca: listy wyboru i ustawianie wyższych poziomów', () => {
    const options = buildMatchFilterOptions(matches, { ...EMPTY_MATCH_FILTERS, vcountry: 'c-de' }, 'poland')
    expect(options.countries.map((o) => o.name)).toEqual(['Niemcy', 'Polska', 'Portugalia'])
    expect(options.cities.map((o) => o.name)).toEqual(['Berlin'])
    // Katalog bez pól rywala (format sprzed 070) — lista rywali pusta.
    expect(options.opponents).toEqual([])
    expect(options.years[0]).toBe('2030')
    expect(cascadeVenueSelection(matches, 'stadium', 'st-oly')).toEqual({ vstadium: 'st-oly', vcity: 'city-ber', vcountry: 'c-de' })
    expect(cascadeVenueSelection(matches, 'country', 'c-pl')).toEqual({ vcountry: 'c-pl', vcity: null, vstadium: null })
  })

  it('stan filtrów w adresie strony przechodzi w obie strony', () => {
    const state = { ...EMPTY_MATCH_FILTERS, comp: ['EURO' as const], venue: ['AWAY' as const], from: '2000', vcity: 'city-ber', opp: 'c-de' }
    const params = new URLSearchParams()
    writeMatchFilters(params, state)
    expect(readMatchFilters(params)).toEqual(state)
  })
})

describe('filtr „Rywal” (kraj-następca, jak karta Kraje)', () => {
  // Rywale: m0 — ZSRR (następca: Rosja), m1 — Rosja, m2 — Niemcy.
  const rivalsCatalog: MatchCatalogDataset = {
    ...catalog,
    countries: [['c-pl', 'Polska'], ['c-de', 'Niemcy'], ['c-pt', 'Portugalia'], ['c-su', 'ZSRR'], ['c-ru', 'Rosja']],
    federations: [['UEFA', 'Unia Europejskich Związków Piłkarskich']],
    matches: [
      tuple({ 0: 'r0', 1: '1980-05-05', 23: 3, 24: 4, 25: 0 }),
      tuple({ 0: 'r1', 1: '2000-05-05', 23: 4, 24: 4, 25: 0 }),
      tuple({ 0: 'r2', 1: '2010-05-05', 23: 1, 24: 1, 25: 0 }),
    ],
  }
  const matches = decodeMatchCatalog(rivalsCatalog)
  const ids = (allowed: Uint8Array) => matches.filter((m) => allowed[m.idx] === 1).map((m) => m.id)

  it('lista rywali łączy poprzedników z następcą', () => {
    const options = buildMatchFilterOptions(matches, EMPTY_MATCH_FILTERS, 'poland')
    expect(options.opponents).toEqual([{ id: 'c-de', name: 'Niemcy' }, { id: 'c-ru', name: 'Rosja (w tym ZSRR)' }])
  })

  it('ten sam filtr w obu perspektywach', () => {
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, opp: 'c-ru' }, 'poland'))).toEqual(['r0', 'r1'])
    expect(ids(allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, opp: 'c-ru' }, 'opponent'))).toEqual(['r0', 'r1'])
  })

  it('opis włączonych filtrów i ich wyłączanie', () => {
    const options = buildMatchFilterOptions(matches, EMPTY_MATCH_FILTERS, 'poland')
    const state = { ...EMPTY_MATCH_FILTERS, from: '1990', to: '1999', comp: ['WORLD_CUP' as const], opp: 'c-ru', conf: ['UEFA' as const], vcountry: 'c-pl' }
    const active = activeMatchFilters(state, options)
    expect(active.map((filter) => [filter.section, filter.label])).toEqual([
      ['period', '1990–1999'],
      ['competition', 'MŚ'],
      ['opponent', 'Rosja (w tym ZSRR)'],
      ['opponent', 'UEFA'],
      ['venue', 'Polska'],
    ])
    // Wyłączenie kraju miejsca czyści całą kaskadę.
    expect(active.find((filter) => filter.key === 'vcountry')?.clear).toEqual({ vcountry: null, vcity: null, vstadium: null })
    expect(activeMatchFilters({ ...EMPTY_MATCH_FILTERS, comp: ['COMPETITIVE', 'FRIENDLY'] }, options)).toEqual([])
  })

  it('filtr nieaktywny na karcie nie zawęża meczów', () => {
    const state = withoutDisabled({ ...EMPTY_MATCH_FILTERS, opp: 'c-ru', from: '2000' }, { opp: 'nie dotyczy' })
    expect(state.opp).toBeNull()
    expect(state.from).toBe('2000')
  })
})

describe('decodePlayers', () => {
  const matches = decodeMatchCatalog(catalog)
  const dataset: PlayersDataset = {
    version: 7,
    countries: [['Polska', 'POL']],
    people: [
      ['p-b', 'Bartosz', 'B', null, '1990-01-01', null, 0, 0, [0], [], 1, 1 | 4],
      ['p-a', 'Adam', 'A', null, null, null, null, null, [], [], 1, 1],
    ],
    facts: [
      [0, 0, 1, 1 | 4 | 8 | (4 << 5), 1, 0, 0, 0, 90, 0],
      [0, 1, 2, 2 | 4 | 8 | 16 | (2 << 5), 0, 1, 1, 1, 45, 1],
      [1, 0, 1, 8 | (1 << 5), 0, 0, 0, 0, 0, 0],
    ],
  }

  it('łączy fakty ze wspólnymi obiektami meczów i dekoduje flagi', () => {
    const players = decodePlayers(dataset, matches)
    expect(players.map((p) => p.id)).toEqual(['p-a', 'p-b'])
    const [adam, bartosz] = players
    expect(adam.rows[0]).toMatchObject({ played: false, bench: true, isStarting: false, position: 'GK' })
    expect(bartosz.is_active).toBe(true)
    expect(bartosz.rows[0].match).toBe(matches[0])
    expect(bartosz.rows[0]).toMatchObject({ isStarting: true, played: true, goals: 1, minutes: 90, outcome: 'W', position: 'ATT' })
    expect(bartosz.rows[1]).toMatchObject({ isStarting: null, isCaptain: true, yellow: 1, red: 1, secondYellow: 1, outcome: 'D', position: 'DEF' })
  })

  it('liczby rzadkie (076) trafiają do właściwego występu, reszta to zera', () => {
    const extras = [[0, 1, 1, 0, 1, 0, 0, 0, 0, 2, 1, 1, 0, 0, 0, 0]]
    const players = decodePlayers({ ...dataset, extras }, matches)
    const bartosz = players.find((p) => p.id === 'p-b')
    expect(bartosz?.rows[1]).toMatchObject({ ownGoals: 1, penGoals: 0, penSaved: 1, gkConceded: 2, gkPenConceded: 1, gkPenSaved: 1, gkSoMissed: 0 })
    expect(bartosz?.rows[0]).toMatchObject({ ownGoals: 0, gkConceded: 0 })
  })

  it('klasyczny hat-trick (085) — znacznik właściwego występu; dane bez klucza — żadnego', () => {
    const players = decodePlayers({ ...dataset, hatTricks: [[0, 1]] }, matches)
    const bartosz = players.find((p) => p.id === 'p-b')
    expect(bartosz?.rows.map((row) => row.classicHatTrick)).toEqual([false, true])
    expect(decodePlayers(dataset, matches).flatMap((p) => p.rows).some((row) => row.classicHatTrick)).toBe(false)
  })

  it('minuty goli (088) — lista przy właściwym występie, inne występy pusta; bez klucza albo pusty — null', () => {
    const players = decodePlayers({ ...dataset, goalMinutes: [[0, 1, 12, 80]] }, matches)
    const bartosz = players.find((p) => p.id === 'p-b')
    expect(bartosz?.rows.map((row) => row.goalMinutes)).toEqual([[], [12, 80]])
    expect(decodePlayers(dataset, matches).flatMap((p) => p.rows).every((row) => row.goalMinutes === null)).toBe(true)
    expect(decodePlayers({ ...dataset, goalMinutes: [] }, matches).flatMap((p) => p.rows).every((row) => row.goalMinutes === null)).toBe(true)
  })

  it('dane bez bitów pozycji (sprzed migracji 075) — pozycja null', () => {
    const players = decodePlayers({ ...dataset, facts: [[0, 0, 1, 1 | 4 | 8, 0, 0, 0, 0, 90, 0]] }, matches)
    expect(players.find((p) => p.id === 'p-b')?.rows[0].position).toBeNull()
  })
})

describe('loadPublicDatasets — spójność wersji', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('dociąga zbiór w nowszej wersji, gdy wersje się różnią', async () => {
    const versions: Record<string, number[]> = { 'match-catalog': [8], 'players-poland': [7, 8] }
    const requested: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      requested.push(url)
      const name = url.split('/api/public/data/')[1].split('?')[0]
      const version = versions[name].shift() ?? 8
      return new Response(JSON.stringify({ version, name }), { status: 200 })
    }))
    const { loadPublicDatasets } = await import('@/lib/public/data/client')
    const data = await loadPublicDatasets(['match-catalog', 'players-poland'], 7)
    expect(data['match-catalog'].version).toBe(8)
    expect(data['players-poland'].version).toBe(8)
    expect(requested).toEqual([
      '/api/public/data/match-catalog?v=7&f=8',
      '/api/public/data/players-poland?v=7&f=1',
      '/api/public/data/players-poland?v=8&f=1',
    ])
  })

  it('korzysta z pamięci przy drugim wejściu', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ version: 3 }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { loadPublicDatasets, peekPublicDatasets } = await import('@/lib/public/data/client')
    await loadPublicDatasets(['match-catalog'], 3)
    expect(peekPublicDatasets(['match-catalog'], 3)).not.toBeNull()
    await loadPublicDatasets(['match-catalog'], 2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
