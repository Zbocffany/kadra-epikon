import { describe, expect, it } from 'vitest'
import { worldMapClasses, worldMapClassLabel, worldMapClassOf, worldMapRampStep } from './worldMap'

const comma = (value: number) => value.toFixed(2).replace('.', ',')

describe('worldMapClasses', () => {
  it('do 5 różnych wartości — każda osobno, zero (liczby) = brak', () => {
    expect(worldMapClasses([0, 3, 1, 3, 2])).toEqual({ bounds: [1, 2, 3], exact: true, openTop: false, coreMax: 3 })
    expect(worldMapClassOf(0, [1, 2, 3])).toBe(0)
    expect(worldMapClassOf(null, [1, 2, 3])).toBe(0)
    expect(worldMapClassOf(2, [1, 2, 3])).toBe(2)
  })

  it('Pkt/mecz: zero to wynik — pierwsza klasa, brak danych osobno', () => {
    const { bounds, exact } = worldMapClasses([0, 1, 3, 3], true)
    expect(bounds).toEqual([0, 1, 3])
    expect(exact).toBe(true)
    expect(worldMapClassOf(0, bounds, true)).toBe(1)
    expect(worldMapClassOf(null, bounds, true)).toBe(0)
    expect(worldMapClassLabel(1, bounds, comma, false, exact)).toBe('0,00')
  })

  it('więcej wartości — kwantyle, podpisy przedziałów', () => {
    const values = [1, 1, 1, 2, 2, 3, 4, 5, 8, 12, 20, 30]
    const { bounds, exact } = worldMapClasses(values)
    expect(exact).toBe(false)
    expect(bounds.length).toBeLessThanOrEqual(5)
    expect(bounds[bounds.length - 1]).toBe(30)
    expect(worldMapClassLabel(1, bounds, String, true, exact)).toBe(bounds[0] === 1 ? '1' : `1–${bounds[0]}`)
    expect(worldMapClassOf(30, bounds)).toBe(bounds.length)
  })

  it('kolory rozłożone na skali 5 stopni', () => {
    expect(worldMapRampStep(0, 3)).toBe(0)
    expect([1, 2, 3].map((index) => worldMapRampStep(index, 3))).toEqual([1, 3, 5])
  })
})
