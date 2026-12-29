import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { buildCountryRows, buildFirstMatchRows, groupCountriesByFederation, isCountryStatsMatch, venueRecords } from '@/lib/public/countries/countries'
import { allowedMatches, countActiveMatchFilters, EMPTY_MATCH_FILTERS, readMatchFilters, toggleFederation, writeMatchFilters } from '@/lib/public/filters/matchFilters'

// Kraje: 0 = Polska, 1 = ZSRR, 2 = Rosja, 3 = Niemcy, 4 = RFN, 5 = Australia.
// Drużyny: 0 = Polska, 1 = ZSRR, 2 = Rosja, 3 = Niemcy, 4 = RFN, 5 = Australia.
// Konfederacje: 0 = AFC, 1 = OFC, 2 = UEFA.
// Indeksy krotki: 8/9 drużyny, 10 strona Polski, 11/12 bramki, 23 kraj rywala, 24 następca, 25 konfederacja.
function match(id: string, date: string, opponent: number, successor: number, federation: number | null, goals: [number, number], overrides: Partial<Record<number, unknown>> = {}): MatchCatalogTuple {
  const base: MatchCatalogTuple = [
    id, date, null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', null, null, 0, opponent, 1, goals[0], goals[1], null, null, 0,
    null, null, null, 1, null, null, true, opponent, successor, federation,
  ]
  for (const [index, value] of Object.entries(overrides)) (base as unknown[])[Number(index)] = value
  return base
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [['c-pl', 'Polska', 'POL'], ['c-su', 'ZSRR', 'URS'], ['c-ru', 'Rosja', 'RUS'], ['c-de', 'Niemcy', 'GER'], ['c-frg', 'RFN', 'FRG'], ['c-au', 'Australia', 'AUS']],
  federations: [['AFC', 'Azjatycka Konfederacja Piłki Nożnej'], ['OFC', 'Konfederacja Piłki Nożnej Oceanii'], ['UEFA', 'Unia Europejskich Związków Piłkarskich']],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['ZSRR', 'URS'], ['Rosja', 'RUS'], ['Niemcy', 'GER'], ['RFN', 'FRG'], ['Australia', 'AUS']],
  competitions: [],
  levels: [],
  matches: [
    match('su1', '1980-04-01', 1, 2, 2, [1, 0]),
    match('ru1', '2012-06-12', 2, 2, 2, [1, 1]),
    match('de1', '1938-09-18', 3, 3, 2, [1, 4]),
    match('frg1', '1974-07-03', 4, 3, 2, [0, 1]),
    match('de2', '2014-10-11', 3, 3, 2, [2, 0]),
    // Australia: w OFC do 2005, potem AFC.
    match('au1', '1997-06-01', 5, 5, 1, [2, 2]),
    match('au2', '2010-09-07', 5, 5, 0, [1, 0]),
    // Okres poza konfederacjami (brak konfederacji w dniu meczu).
    match('au0', '1960-01-01', 5, 5, null, [3, 0]),
    // Walkower i mecz zaplanowany — poza zestawieniem.
    match('wo', '2022-03-24', 2, 2, 2, [0, 0], { 4: 'WALKOVER', 15: 1 }),
    match('sch', '2030-01-01', 2, 2, 2, [0, 0], { 3: 'SCHEDULED', 22: false }),
  ],
}

const matches = decodeMatchCatalog(catalog)
const countryMatches = matches.filter(isCountryStatsMatch)

describe('katalog meczów — format 3', () => {
  it('dekoduje kraj rywala, następcę i konfederację z dnia meczu', () => {
    expect(matches[0]).toMatchObject({ opponentCountryName: 'ZSRR', opponentSuccessorName: 'Rosja', opponentSuccessorFifa: 'RUS', opponentFederation: 'UEFA' })
    expect(matches[7].opponentFederation).toBeNull()
  })

  it('starsza odpowiedź bez nowych pól nie psuje dekodowania', () => {
    const old = decodeMatchCatalog({ ...catalog, federations: undefined, matches: [catalog.matches[0].slice(0, 23) as MatchCatalogTuple] })
    expect(old[0]).toMatchObject({ opponentCountryId: null, opponentSuccessorId: null, opponentFederation: null })
  })
})

describe('karta Kraje', () => {
  it('bierze rozegrane mecze statystyczne z rywalem, bez walkowerów', () => {
    expect(countryMatches.map((m) => m.id)).toEqual(['su1', 'ru1', 'de1', 'frg1', 'de2', 'au1', 'au2', 'au0'])
  })

  it('dolicza poprzedników do następcy i dzieli wiersz na okresy', () => {
    const rows = buildCountryRows(countryMatches)
    const russia = rows.find((row) => row.key === 'c-ru')
    expect(russia).toMatchObject({ name: 'Rosja', fifa: 'RUS', predecessors: ['ZSRR'] })
    expect(russia?.stats).toMatchObject({ matches: 2, wins: 1, draws: 1, losses: 0, scored: 2, conceded: 1, fromYear: 1980, toYear: 2012 })
    expect(russia?.stats.pointsPerMatch).toBe(2)
    expect(russia?.parts.map((part) => part.name)).toEqual(['ZSRR', 'Rosja'])

    // Niemcy → RFN → Niemcy: trzy okresy, poprzednik tylko RFN.
    const germany = rows.find((row) => row.key === 'c-de')
    expect(germany?.predecessors).toEqual(['RFN'])
    expect(germany?.parts.map((part) => `${part.name} ${part.stats.fromYear}`)).toEqual(['Niemcy 1938', 'RFN 1974', 'Niemcy 2014'])
    expect(germany?.stats).toMatchObject({ matches: 3, wins: 1, losses: 2 })

    const australia = rows.find((row) => row.key === 'c-au')
    expect(australia?.predecessors).toEqual([])
    expect(australia?.parts).toHaveLength(1)
  })

  it('grupuje po konfederacji z dnia meczu (kraj może być w dwóch grupach)', () => {
    const groups = groupCountriesByFederation(countryMatches)
    expect(groups.map((group) => group.key)).toEqual(['UEFA', 'AFC', 'OFC', 'none'])
    expect(groups.find((group) => group.key === 'OFC')?.rows.map((row) => row.name)).toEqual(['Australia'])
    expect(groups.find((group) => group.key === 'AFC')?.rows[0].stats.matches).toBe(1)
    expect(groups.find((group) => group.key === 'none')).toMatchObject({ label: 'Bez konfederacji' })
    expect(groups.find((group) => group.key === 'UEFA')?.stats.matches).toBe(5)
  })
})

describe('karta Rywale → Ogólne (2026-12-28)', () => {
  it('bilans według miejsca meczu — u siebie, na wyjeździe, na neutralnym; mecz bez miejsca pominięty', () => {
    const germany = buildCountryRows(countryMatches).find((row) => row.key === 'c-de')
    // Indeks 19 krotki: 1 = u siebie, 2 = na wyjeździe, 3 = na neutralnym; w zestawie wszystkie mecze „u siebie”.
    expect(venueRecords(germany?.matches ?? [])).toEqual({
      HOME: { matches: 3, wins: 1, draws: 0, losses: 2 },
      AWAY: { matches: 0, wins: 0, draws: 0, losses: 0 },
      NEUTRAL: { matches: 0, wins: 0, draws: 0, losses: 0 },
    })
    const mixed = decodeMatchCatalog({
      ...catalog,
      matches: [
        match('a', '2000-01-01', 3, 3, 2, [1, 0], { 19: 2 }),
        match('b', '2001-01-01', 3, 3, 2, [1, 1], { 19: 3 }),
        match('c', '2002-01-01', 3, 3, 2, [0, 2], { 19: null }),
      ],
    })
    expect(venueRecords(mixed)).toEqual({
      HOME: { matches: 0, wins: 0, draws: 0, losses: 0 },
      AWAY: { matches: 1, wins: 1, draws: 0, losses: 0 },
      NEUTRAL: { matches: 1, wins: 0, draws: 1, losses: 0 },
    })
  })

  it('Pierwszy mecz: numer rywala w kolejności pierwszych meczów, poprzednik liczy się do następcy', () => {
    const rows = buildFirstMatchRows(countryMatches)
    expect(rows.map((row) => `${row.number}. ${row.name} ${row.first.id}`)).toEqual(['1. Niemcy de1', '2. Australia au0', '3. Rosja su1'])
    // Liczby wiersza — cała historia z rywalem (Rosja: ZSRR 1980 + Rosja 2012).
    expect(rows.find((row) => row.key === 'c-ru')?.stats.matches).toBe(2)
  })
})

describe('filtr „Konfederacja rywala”', () => {
  it('zawęża mecze do konfederacji rywala z dnia meczu; mecze poza konfederacjami odpadają', () => {
    const allowed = allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, conf: ['AFC', 'OFC'] }, 'poland')
    expect(countryMatches.filter((m) => allowed[m.idx] === 1).map((m) => m.id)).toEqual(['au1', 'au2'])
  })

  it('stan w adresie: kolejność przycisków, bez nieznanych wartości; liczy się do „Skasuj filtry”', () => {
    const state = readMatchFilters(new URLSearchParams('conf=OFC,XYZ,UEFA,UEFA'))
    expect(state.conf).toEqual(['UEFA', 'OFC'])
    expect(countActiveMatchFilters(state)).toBe(2)
    const params = new URLSearchParams()
    writeMatchFilters(params, state)
    expect(params.toString()).toBe('conf=UEFA%2COFC')
    expect(toggleFederation(['OFC'], 'CAF')).toEqual(['CAF', 'OFC'])
    expect(toggleFederation(['CAF', 'OFC'], 'CAF')).toEqual(['OFC'])
  })
})
