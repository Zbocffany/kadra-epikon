import { describe, expect, it } from 'vitest'
import { DOT_MIN_PX, dotLegendValues, dotRadiusScale } from '@/lib/public/maps/cityDots'

describe('dotRadiusScale', () => {
  it('pole kropki proporcjonalne do wartości, największa — pełny promień, najmniejsza nie poniżej minimum', () => {
    const radius = dotRadiusScale(91, 22)
    expect(radius(91)).toBeCloseTo(22)
    // Czterokrotnie większa wartość — dwukrotnie większy promień (pole ∝ wartość).
    expect(radius(36) / radius(9)).toBeCloseTo(2)
    expect(radius(1)).toBe(DOT_MIN_PX)
  })

  it('małe liczby (stadiony 1–4): kropka wartości 1 nie rośnie ponad 6 px', () => {
    const radius = dotRadiusScale(4, 22)
    expect(radius(1)).toBeCloseTo(6)
    expect(radius(4)).toBeCloseTo(12)
    // Telefon — ta sama proporcja w mniejszej skali.
    expect(dotRadiusScale(4, 11)(1)).toBeCloseTo(3)
  })

  it('bez wartości — minimum', () => {
    expect(dotRadiusScale(0, 22)(0)).toBe(DOT_MIN_PX)
  })
})

describe('dotLegendValues', () => {
  it('1, okrągła wartość pośrodku i największa', () => {
    expect(dotLegendValues(91)).toEqual([1, 10, 91])
    expect(dotLegendValues(12)).toEqual([1, 5, 12])
    expect(dotLegendValues(4)).toEqual([1, 2, 4])
    expect(dotLegendValues(2)).toEqual([1, 2])
    expect(dotLegendValues(1)).toEqual([1])
    expect(dotLegendValues(0)).toEqual([])
  })

  it('duże liczby (widzowie): okrągła wartość do połowy największej, mniejsza o dwa kroki 1 · 2 · 5', () => {
    expect(dotLegendValues(98513)).toEqual([5000, 20000, 98513])
    expect(dotLegendValues(3201171)).toEqual([200000, 1000000, 3201171])
    expect(dotLegendValues(57538)).toEqual([5000, 20000, 57538])
    expect(dotLegendValues(1500)).toEqual([100, 500, 1500])
  })
})
