import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import {
  allowedMatches,
  competitiveGroupState,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  isCompetitionSelected,
  normalizeCompetitions,
  readMatchFilters,
  toggleCompetition,
  toggleCompetitiveGroup,
  writeMatchFilters,
  type FilterCompetitionKey,
} from '@/lib/public/filters/matchFilters'

// Rozgrywki: 0 = Towarzyski, 1 = Mistrzostwa Świata, 2 = Mistrzostwa Europy, 3 = Liga Narodów,
// 4 = Igrzyska Olimpijskie (bez własnego przycisku — klucz OTHER).
function match(id: string, competitionIdx: number): MatchCatalogTuple {
  return [id, '2000-01-01', null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', competitionIdx, null, 0, 1, 1, 1, 0, null, null, 0, null, null, null, 0, null, null, true]
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['Niemcy', 'GER']],
  competitions: ['Towarzyski', 'Mistrzostwa Świata', 'Mistrzostwa Europy', 'Liga Narodów', 'Igrzyska Olimpijskie'],
  levels: [],
  matches: [match('fr', 0), match('wc', 1), match('eu', 2), match('nl', 3), match('ol', 4)],
}

const matches = decodeMatchCatalog(catalog)

function ids(comp: FilterCompetitionKey[]): string[] {
  const allowed = allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, comp }, 'poland')
  return matches.filter((m) => allowed[m.idx] === 1).map((m) => m.id)
}

describe('filtr rozgrywek: O stawkę / Towarzyskie', () => {
  it('O stawkę = wszystko poza towarzyskimi, także rozgrywki bez własnego przycisku', () => {
    expect(ids(['COMPETITIVE'])).toEqual(['wc', 'eu', 'nl', 'ol'])
    expect(ids(['FRIENDLY'])).toEqual(['fr'])
  })

  it('zawężenie do MŚ / ME / LN pomija rozgrywki bez przycisku', () => {
    expect(ids(['WORLD_CUP'])).toEqual(['wc'])
    expect(ids(['EURO', 'FRIENDLY'])).toEqual(['fr', 'eu'])
  })

  it('O stawkę + Towarzyskie = wszystkie mecze i nie liczy się jako filtr', () => {
    expect(ids(['COMPETITIVE', 'FRIENDLY'])).toEqual(['fr', 'wc', 'eu', 'nl', 'ol'])
    expect(countActiveMatchFilters({ ...EMPTY_MATCH_FILTERS, comp: ['COMPETITIVE', 'FRIENDLY'] })).toBe(0)
    expect(countActiveMatchFilters({ ...EMPTY_MATCH_FILTERS, comp: ['COMPETITIVE'] })).toBe(1)
  })

  it('kliknięcie O stawkę zaznacza całą grupę, drugie — odznacza', () => {
    expect(toggleCompetitiveGroup([])).toEqual(['COMPETITIVE'])
    expect(toggleCompetitiveGroup(['WORLD_CUP', 'FRIENDLY'])).toEqual(['COMPETITIVE', 'FRIENDLY'])
    expect(toggleCompetitiveGroup(['COMPETITIVE', 'FRIENDLY'])).toEqual(['FRIENDLY'])
  })

  it('przy całej grupie kliknięcie MŚ zawęża do MŚ; potem przyciski się przełączają', () => {
    expect(toggleCompetition(['COMPETITIVE'], 'WORLD_CUP')).toEqual(['WORLD_CUP'])
    expect(toggleCompetition(['WORLD_CUP'], 'EURO')).toEqual(['WORLD_CUP', 'EURO'])
    expect(toggleCompetition(['WORLD_CUP', 'EURO'], 'EURO')).toEqual(['WORLD_CUP'])
    // Wszystkie trzy zawężenia = cała grupa.
    expect(toggleCompetition(['WORLD_CUP', 'EURO'], 'NATIONS_LEAGUE')).toEqual(['COMPETITIVE'])
    expect(toggleCompetition(['COMPETITIVE'], 'FRIENDLY')).toEqual(['COMPETITIVE', 'FRIENDLY'])
  })

  it('stan przycisków: cała grupa, część, nic', () => {
    expect(competitiveGroupState(['COMPETITIVE'])).toBe('all')
    expect(competitiveGroupState(['EURO', 'FRIENDLY'])).toBe('partial')
    expect(competitiveGroupState(['FRIENDLY'])).toBe('none')
    expect(isCompetitionSelected(['COMPETITIVE'], 'EURO')).toBe(true)
    expect(isCompetitionSelected(['COMPETITIVE'], 'FRIENDLY')).toBe(false)
  })

  it('filtr etapu: tylko MŚ i ME — towarzyskie, LN i inne rozgrywki (IO) odpadają', () => {
    const allowed = allowedMatches(matches, { ...EMPTY_MATCH_FILTERS, stage: ['TOURNAMENT'] }, 'poland')
    expect(matches.filter((m) => allowed[m.idx] === 1).map((m) => m.id)).toEqual(['wc', 'eu'])
  })

  it('adres: stare comp=MŚ,ME,LN to cała grupa; zapis i odczyt w postaci kanonicznej', () => {
    expect(readMatchFilters(new URLSearchParams('comp=WORLD_CUP,EURO,NATIONS_LEAGUE')).comp).toEqual(['COMPETITIVE'])
    expect(readMatchFilters(new URLSearchParams('comp=FRIENDLY,EURO,BOGUS')).comp).toEqual(['EURO', 'FRIENDLY'])
    const params = new URLSearchParams()
    writeMatchFilters(params, { ...EMPTY_MATCH_FILTERS, comp: normalizeCompetitions(['FRIENDLY', 'COMPETITIVE', 'EURO']) })
    expect(params.get('comp')).toBe('COMPETITIVE,FRIENDLY')
  })
})
