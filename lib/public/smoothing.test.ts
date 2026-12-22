import { describe, expect, it } from 'vitest'
import { movingAverageByX, movingWindowSize, pooledMovingAverage, pooledSums, smoothYears } from '@/lib/public/smoothing'

describe('movingWindowSize', () => {
  it('100 punktów, przy krótszej liście co piąty (10–100), nie więcej niż lista', () => {
    expect([0, 3, 30, 118, 400, 573, 2000].map(movingWindowSize)).toEqual([0, 3, 10, 24, 80, 100, 100])
  })
})

describe('movingAverageByX', () => {
  it('okna kolejnych punktów wg x: średnia y, zakres x, pasmo niepewności', () => {
    const points = [{ x: 30, y: 3 }, { x: 10, y: 0 }, { x: 20, y: 3 }, { x: 40, y: 1 }]
    const windows = movingAverageByX(points, 2)
    expect(windows.map((window) => [window.from, window.to, window.x, window.mean])).toEqual([[10, 20, 15, 1.5], [20, 30, 25, 3], [30, 40, 35, 2]])
    expect(windows[1].margin).toBe(0)
    expect(windows[0].margin).toBeCloseTo(1.96 * Math.sqrt(4.5 / 2))
    expect(movingAverageByX(points, 10).map((window) => [window.count, window.mean])).toEqual([[4, 1.75]])
    expect(movingAverageByX([], 5)).toEqual([])
  })

  it('najwyżej `maxWindows` okien, zawsze z ostatnim', () => {
    const points = Array.from({ length: 50 }, (_, index) => ({ x: index, y: index % 3 }))
    const windows = movingAverageByX(points, 10, 8)
    expect(windows.length).toBeLessThanOrEqual(9)
    expect(windows[0].from).toBe(0)
    expect(windows[windows.length - 1].to).toBe(49)
  })
})

describe('pooledMovingAverage', () => {
  it('rok ± promień z sum (nie średnia średnich); lata bez danych pomijane', () => {
    const values = pooledMovingAverage([
      { at: 2000, sum: 10, count: 1 },
      { at: 2001, sum: 0, count: 0 },
      { at: 2002, sum: 90, count: 9 },
      { at: 2010, sum: 5, count: 1 },
    ], 2)
    expect(values.get(2000)).toEqual({ value: 10, from: 2000, to: 2002 })
    expect(values.get(2001)).toEqual({ value: 10, from: 2000, to: 2002 })
    expect(values.get(2010)).toEqual({ value: 5, from: 2010, to: 2010 })
    expect(pooledMovingAverage([{ at: 1, sum: 0, count: 0 }], 2).get(1)).toEqual({ value: null, from: 1, to: 1 })
  })
})

describe('pooledSums', () => {
  it('kilka sum naraz z lat ± promień; pozycje bez danych pomijane w sumach', () => {
    const pooled = pooledSums([
      { at: 2000, sums: { matches: 2, goals: 5 } },
      { at: 2001, sums: { matches: 0, goals: 0 }, present: false },
      { at: 2003, sums: { matches: 4, goals: 3 } },
      { at: 2006, sums: { matches: 1, goals: 1 } },
    ], 2)
    expect(pooled.get(2000)).toEqual({ sums: { matches: 2, goals: 5 }, from: 2000, to: 2000 })
    expect(pooled.get(2001)).toEqual({ sums: { matches: 6, goals: 8 }, from: 2000, to: 2003 })
    expect(pooled.get(2003)).toEqual({ sums: { matches: 4, goals: 3 }, from: 2003, to: 2003 })
    expect(pooled.get(2006)).toEqual({ sums: { matches: 1, goals: 1 }, from: 2006, to: 2006 })
  })

  it('podpis lat', () => {
    expect([smoothYears(2014, 2018), smoothYears(1921, 1921)]).toEqual(['lata 2014–2018', 'rok 1921'])
  })
})
