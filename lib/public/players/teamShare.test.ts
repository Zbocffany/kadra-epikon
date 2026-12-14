import { describe, expect, it } from 'vitest'
import { countWithin, teamShare } from './teamShare'

const DATES = ['2020-01-01', '2020-02-01', '2020-03-01', '2020-04-01', '2020-05-01']

describe('countWithin', () => {
  it('liczy daty z obu końców włącznie', () => {
    expect(countWithin(DATES, '2020-02-01', '2020-04-01')).toBe(3)
    expect(countWithin(DATES, '2020-01-01', '2020-05-01')).toBe(5)
  })

  it('końce poza listą — tylko daty w środku', () => {
    expect(countWithin(DATES, '2020-01-15', '2020-03-15')).toBe(2)
    expect(countWithin(DATES, '2021-01-01', '2021-12-31')).toBe(0)
  })
})

describe('teamShare', () => {
  it('występy / mecze kadry od debiutu do ostatniego meczu', () => {
    expect(teamShare(3, '2020-01-01', '2020-05-01', DATES)).toEqual({ teamMatches: 5, share: 0.6 })
    expect(teamShare(3, '2020-02-01', '2020-04-01', DATES)).toEqual({ teamMatches: 3, share: 1 })
  })

  it('poniżej 3 występów — brak', () => {
    expect(teamShare(2, '2020-01-01', '2020-05-01', DATES)).toBeNull()
    expect(teamShare(0, null, null, DATES)).toBeNull()
  })

  it('bez meczów kadry w zakresie — brak, nigdy ponad 100%', () => {
    expect(teamShare(3, '2021-01-01', '2021-12-31', DATES)).toBeNull()
    expect(teamShare(4, '2020-02-01', '2020-04-01', DATES)?.share).toBe(1)
  })
})
