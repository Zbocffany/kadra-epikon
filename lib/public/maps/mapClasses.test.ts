import { describe, expect, it } from 'vitest'
import { mapClassBounds, mapClassingOf, naturalBreaks, quantileBreaks } from './mapClasses'

// Sędziowie na kraj (dane z 2026-12-08: 71 krajów, długi ogon jedynek) — wartość × liczba krajów.
const REFEREES_PER_COUNTRY = ([[1, 24], [2, 8], [3, 7], [4, 5], [5, 1], [6, 6], [7, 2], [8, 3], [9, 1], [10, 5], [11, 1], [12, 3], [14, 1], [15, 1], [20, 1], [21, 2]] as const)
  .flatMap(([value, count]) => Array<number>(count).fill(value))

describe('mapClasses', () => {
  it('liczby — naturalne przerwy: czołówka osobno, nie „10–21” w jednym kolorze', () => {
    expect(quantileBreaks([...REFEREES_PER_COUNTRY].sort((a, b) => a - b))).toEqual([1, 2, 4, 9, 21])
    expect(mapClassBounds(REFEREES_PER_COUNTRY, 'breaks')).toEqual([2, 5, 9, 15, 21])
  })

  it('mapa Polski (Zawodnicy wg województw) — prawie równe wartości w jednej klasie', () => {
    const players = [8, 10, 11, 12, 16, 17, 20, 22, 23, 25, 34, 39, 47, 48, 55, 68]
    // Kwantyle rozdzielały Małopolskie (47) i Łódzkie (48).
    expect(mapClassBounds(players, 'quantiles')).toEqual([12, 20, 25, 47, 68])
    expect(mapClassBounds(players, 'breaks')).toEqual([12, 25, 39, 55, 68])
  })

  it('równe wartości nigdy w dwóch klasach; do 5 różnych — każda osobno', () => {
    const bounds = naturalBreaks([1, 1, 1, 1, 2, 2, 3, 3, 3, 10, 10, 11, 30, 31])
    expect(bounds).toEqual([...new Set(bounds)])
    expect(bounds[bounds.length - 1]).toBe(31)
    expect(mapClassBounds([3, 1, 1, 2, 9], 'breaks')).toEqual([1, 2, 3, 9])
  })

  it('liczba — przerwy, średnia — kwantyle', () => {
    expect(mapClassingOf(true)).toBe('breaks')
    expect(mapClassingOf(false)).toBe('quantiles')
  })
})
