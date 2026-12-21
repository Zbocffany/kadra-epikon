import { describe, expect, it } from 'vitest'
import {
  activityDisplayName,
  activityReasons,
  mergeKeptRows,
  parseActivityList,
  parseActivitySide,
  parseActivityThreshold,
  yearsLabel,
  type ActivityCheckRow,
} from '@/lib/admin/activityCheck'

const row = (overrides: Partial<ActivityCheckRow>): ActivityCheckRow => ({
  list: 'active',
  id: 'p1',
  firstName: 'Jan',
  lastName: 'Kowalski',
  nickname: null,
  birthDate: '1980-05-23',
  deathDate: null,
  isActive: true,
  age: 46,
  side: 'PL',
  coach: false,
  referee: false,
  matches: 2,
  lastMatchDate: '2005-05-29',
  lastTeamName: 'Polska',
  lastTeamFifa: 'POL',
  ...overrides,
})

describe('activityCheck', () => {
  it('odmiana lat', () => {
    expect([1, 2, 4, 5, 12, 14, 22, 35, 44, 46, 112].map(yearsLabel)).toEqual([
      '1 rok', '2 lata', '4 lata', '5 lat', '12 lat', '14 lat', '22 lata', '35 lat', '44 lata', '46 lat', '112 lat',
    ])
  })

  it('progi, lista i strona z adresu — błędne wartości dają domyślne', () => {
    expect([parseActivityThreshold('50', 45), parseActivityThreshold('x', 45), parseActivityThreshold('5', 45), parseActivityThreshold(null, 35)]).toEqual([50, 45, 45, 35])
    expect([parseActivityList('inactive'), parseActivityList('cokolwiek'), parseActivityList(null)]).toEqual(['inactive', 'active', 'active'])
    expect([parseActivitySide('PL'), parseActivitySide('RIVAL'), parseActivitySide('NONE'), parseActivitySide('pl')]).toEqual(['PL', 'RIVAL', 'NONE', 'all'])
  })

  it('powody: wiek ponad próg, trener, sędzia, zmarły, brak daty urodzenia; lista nieaktywnych — sam wiek', () => {
    expect(activityReasons(row({}), 45)).toEqual(['46 lat'])
    expect(activityReasons(row({ age: 30, coach: true, referee: true }), 45)).toEqual(['trener', 'sędzia'])
    expect(activityReasons(row({ deathDate: '2020-01-01', age: 80 }), 45)).toEqual(['nie żyje'])
    expect(activityReasons(row({ birthDate: null, age: null }), 45)).toEqual(['brak daty urodzenia'])
    expect(activityReasons(row({ list: 'inactive', isActive: false, age: 35 }), 45)).toEqual(['35 lat'])
  })

  it('nazwa: pseudonim przed imieniem i nazwiskiem', () => {
    expect(activityDisplayName({ firstName: 'Kazimierz', lastName: 'Deyna', nickname: null })).toBe('Kazimierz Deyna')
    expect(activityDisplayName({ firstName: 'Edson', lastName: 'Nascimento', nickname: 'Pelé' })).toBe('Pelé')
    expect(activityDisplayName({ firstName: null, lastName: null, nickname: null })).toBe('—')
  })

  it('zmienieni w tej sesji zostają na liście po zniknięciu z bazy, w kolejności nazwisk', () => {
    const cabaj = row({ id: 'c', lastName: 'Cabaj' })
    const enrique = row({ id: 'e', lastName: 'Enrique', side: 'RIVAL' })
    const zielinski = row({ id: 'z', lastName: 'Zieliński' })
    // Baza po zmianie Cabaja nie zwraca go już na liście aktywnych.
    expect(mergeKeptRows([zielinski, enrique], [cabaj]).map((r) => r.id)).toEqual(['c', 'e', 'z'])
    // Wiersz z bazy ma pierwszeństwo przed zapamiętanym (cofnięta zmiana).
    expect(mergeKeptRows([{ ...cabaj, isActive: true }], [{ ...cabaj, isActive: false }])[0].isActive).toBe(true)
  })
})
