import { describe, expect, it } from 'vitest'
import { mapClassBounds, mapClassingOf, naturalBreaks, quantileBreaks, regionMapClasses, regionMapClassLabel, regionMapClassOf } from './mapClasses'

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

  it('wartość odstająca (Polska — mecze u siebie) nie zabiera koloru: najwyższa klasa otwarta', () => {
    // Mecze wg kraju (dane z 2026-12-10): Polska 219, potem 14, 11, 11, 10…; 30 krajów z 1–2 meczami.
    const rest = ([[1, 16], [2, 14], [3, 11], [4, 10], [5, 6], [6, 2], [7, 1], [8, 5], [9, 1], [10, 1], [11, 2], [14, 1]] as const)
      .flatMap(([value, count]) => Array<number>(count).fill(value))
    const classes = regionMapClasses([219, ...rest], false, 'breaks')
    expect(classes.bounds).toEqual([2, 4, 6, 9, 14])
    expect(classes.openTop).toBe(true)
    expect(classes.coreMax).toBe(14)
    expect(regionMapClassOf(219, classes.bounds)).toBe(5)
    expect(regionMapClassLabel(5, classes.bounds, String, true, classes.exact, classes.openTop)).toBe('od 10')
    // Bez wartości odstającej (sędziowie: 21 i 21) — bez zmian; średnie (kwantyle) — bez zasady.
    expect(regionMapClasses(REFEREES_PER_COUNTRY, false, 'breaks')).toEqual({ bounds: [2, 5, 9, 15, 21], exact: false, openTop: false, coreMax: 21 })
    expect(regionMapClasses([219, ...rest], false, 'quantiles').openTop).toBe(false)
    // Do 5 różnych wartości — każda osobno, odstającej nie wydziela.
    expect(regionMapClasses([1, 2, 3, 200], false, 'breaks').openTop).toBe(false)
  })

  it('liczba — przerwy, średnia — kwantyle', () => {
    expect(mapClassingOf(true)).toBe('breaks')
    expect(mapClassingOf(false)).toBe('quantiles')
  })
})
