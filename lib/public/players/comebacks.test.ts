import { describe, expect, it } from 'vitest'
import { adjustedGap, countBetween, findComebacks } from '@/lib/public/players/comebacks'
import type { PlayerRow } from '@/lib/public/players/players'

// Wiersz występu — tylko pola używane przez powroty.
const row = (date: string, goals = 0, played = true) => ({ played, goals, match: { date } }) as unknown as PlayerRow

describe('adjustedGap', () => {
  it('przerwa bez wojny — pełny czas, próg roku kalendarzowego', () => {
    expect(adjustedGap('2016-11-14', '2024-10-15')).toMatchObject({ warDays: 0, isComeback: true, effectiveEnd: '2024-10-15' })
    expect(adjustedGap('2019-06-10', '2020-06-09').isComeback).toBe(false)
    expect(adjustedGap('2019-06-10', '2020-06-10').isComeback).toBe(true)
  })

  it('mecz tuż przed wojną i tuż po niej — bez powrotu', () => {
    const gap = adjustedGap('1939-08-27', '1946-06-11')
    expect(gap.days).toBe(0)
    expect(gap.warDays).toBe(gap.totalDays)
    expect(gap.isComeback).toBe(false)
  })

  it('przerwa przez wojnę — liczy się tylko czas, w którym kadra grała', () => {
    const gap = adjustedGap('1937-06-01', '1947-06-01')
    expect(gap.warDays).toBe(2480)
    expect(gap.days).toBe(gap.totalDays - 2480)
    expect(gap.isComeback).toBe(true)
    // Krótko przed i krótko po wojnie — mniej niż rok gry kadry.
    expect(adjustedGap('1939-05-01', '1946-09-01').isComeback).toBe(false)
  })
})

describe('countBetween', () => {
  it('liczy daty pomiędzy (bez skrajnych)', () => {
    const dates = ['2020-01-01', '2020-02-01', '2020-03-01', '2020-04-01']
    expect(countBetween(dates, '2020-01-01', '2020-04-01')).toBe(2)
    expect(countBetween(dates, '2019-12-31', '2020-04-02')).toBe(4)
    expect(countBetween(dates, '2020-02-01', '2020-02-01')).toBe(0)
  })
})

describe('findComebacks', () => {
  it('przerwy od roku, od najdłuższej; mecze i gole przed / po; ławka i kolejność wierszy bez znaczenia', () => {
    const rows = [
      row('2015-03-01', 1),
      row('2010-01-01', 2),
      row('2012-06-01', 0, false),
      row('2010-05-01'),
      row('2016-01-01', 1),
      row('2020-01-01', 3),
    ]
    const gaps = findComebacks(rows, ['2011-01-01', '2012-01-01', '2016-06-01'])
    expect(gaps.map((gap) => `${gap.leave.match.date}→${gap.back.match.date}`)).toEqual(['2010-05-01→2015-03-01', '2016-01-01→2020-01-01'])
    expect(gaps[0]).toMatchObject({ missed: 2, beforeApps: 2, beforeGoals: 2, afterApps: 3, afterGoals: 5 })
    expect(gaps[1]).toMatchObject({ missed: 1, beforeApps: 4, beforeGoals: 4, afterApps: 1, afterGoals: 3 })
  })

  it('wojna: przerwa liczona bez niej, kolejność według przerwy bez wojny', () => {
    const gaps = findComebacks([row('1938-09-01'), row('1947-09-01'), row('1948-01-01'), row('1951-01-01')], [])
    // 1938 → 1947: ok. 2,2 roku gry kadry (pełny czas 9 lat); 1948 → 1951: 3 lata — dłuższa.
    expect(gaps.map((gap) => gap.back.match.date)).toEqual(['1951-01-01', '1947-09-01'])
    expect(gaps[1].warDays).toBeGreaterThan(0)
  })
})
