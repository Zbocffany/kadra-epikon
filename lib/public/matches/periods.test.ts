import { describe, expect, it } from 'vitest'
import { decadeStartForYear, monthOfDate, MONTH_NAMES, weekdayOfDate, WEEKDAY_NAMES } from '@/lib/public/matches/periods'

describe('okresy meczów', () => {
  it('dekady od roku kończącego się jedynką', () => {
    expect(decadeStartForYear(2020)).toBe(2011)
    expect(decadeStartForYear(2021)).toBe(2021)
  })

  it('miesiąc z daty', () => {
    expect(monthOfDate('2002-06-14')).toBe(6)
    expect(monthOfDate('1921-12-18')).toBe(12)
  })

  it('dzień tygodnia od poniedziałku (1) do niedzieli (7)', () => {
    expect(weekdayOfDate('2002-06-14')).toBe(5) // piątek — Polska – USA, MŚ 2002
    expect(weekdayOfDate('2022-11-22')).toBe(2) // wtorek — Meksyk – Polska, MŚ 2022
    expect(weekdayOfDate('1921-12-18')).toBe(7) // niedziela — pierwszy mecz, Węgry – Polska
    expect(weekdayOfDate('2024-02-29')).toBe(4) // czwartek, rok przestępny
  })

  it('nazwy dla wszystkich miesięcy i dni', () => {
    expect(Object.keys(MONTH_NAMES)).toHaveLength(12)
    expect(Object.keys(WEEKDAY_NAMES)).toHaveLength(7)
    expect(MONTH_NAMES[9].inPhrase).toBe('we wrześniu')
    expect(WEEKDAY_NAMES[3].name).toBe('Środa')
  })
})
