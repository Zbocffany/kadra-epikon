import { describe, expect, it } from 'vitest'
import type { GoalKind, MatchSummary, SummaryGoal, SummaryPerson } from '@/lib/public/matches/summary'
import { goalSpeed, minutesBetween, playerGoalClocks, type GoalClock } from '@/lib/public/players/goalSpeed'

const person = (id: string): SummaryPerson => ({ id, first_name: null, last_name: id, nickname: null })
const KRY = person('kry')
const RIV = person('riv')
const goal = (minute: number | null, scorer: SummaryPerson | null, extra = 0, kind: GoalKind = 'goal', order = 0): SummaryGoal =>
  ({ minute, extra, side: 1, kind, scorer, assist: null, order })
const summary = (goals: SummaryGoal[]): MatchSummary =>
  ({ htHome: null, htAway: null, goals, misses: [], cards: [], subs: [], starters: [11, 11], referee: null, lineup: [], rivalXi: null })
const at = (minute: number, extra = 0): GoalClock => ({ minute, extra })

describe('minutesBetween', () => {
  it('w jednej części — z doliczonym czasem, przez przerwę — bez doliczonego czasu poprzedniej części', () => {
    expect(minutesBetween(at(40), at(43))).toBe(3)
    expect(minutesBetween(at(89), at(90, 3))).toBe(4)
    expect(minutesBetween(at(44), at(46))).toBe(2)
    expect(minutesBetween(at(45, 2), at(47))).toBe(2)
    expect(minutesBetween(at(80), at(95))).toBe(15)
    expect(minutesBetween(at(0), at(90, 3))).toBe(93)
  })
})

describe('playerGoalClocks', () => {
  it('gole i karne zawodnika po kolei, bez samobójczych i cudzych; gol bez minuty — null', () => {
    const data = summary([goal(43, KRY), goal(9, KRY), goal(41, KRY, 0, 'penalty'), goal(20, RIV), goal(30, KRY, 0, 'own'), goal(40, KRY)])
    expect(playerGoalClocks(data, 'kry')).toEqual([at(9), at(40), at(41), at(43)])
    expect(playerGoalClocks(summary([goal(10, KRY), goal(null, KRY)]), 'kry')).toBeNull()
    expect(playerGoalClocks(data, 'nikt')).toEqual([])
  })
})

describe('goalSpeed', () => {
  const four = [at(9), at(40), at(41), at(43)]

  it('Od 1. gola — najszybsza seria N goli; Od wejścia — minuta gry przy N-tym golu (1. skład)', () => {
    expect(goalSpeed(four, 3, true, null)).toMatchObject({ nth: 3, span: 3, spanStart: 1, fromEntry: 41, subOn: null })
    expect(goalSpeed(four, 2, true, null)).toMatchObject({ span: 1, spanStart: 1, fromEntry: 40 })
    expect(goalSpeed(four, 4, true, null)).toMatchObject({ span: 34, spanStart: 0, fromEntry: 43 })
    expect(goalSpeed(four, 5, true, null)).toBeNull()
    expect(goalSpeed(null, 2, true, null)).toBeNull()
  })

  it('z ławki: od wejścia (wejście w 46. i gol w 67. = 22. minuta gry), doliczony czas się liczy', () => {
    const buksa = [at(67), at(90, 2), at(90, 4)]
    expect(goalSpeed(buksa, 3, false, { minute: 46, extra: 0 })).toMatchObject({ span: 27, fromEntry: 49, subOn: { minute: 46, extra: 0 } })
    expect(goalSpeed([at(60), at(61)], 2, false, { minute: 60, extra: 0 })?.fromEntry).toBe(2)
    // Skład nieznany albo wejście bez minuty — bez minuty gry; gol przed wejściem (błąd danych) — 0.
    expect(goalSpeed(buksa, 3, null, null)?.fromEntry).toBeNull()
    expect(goalSpeed(buksa, 3, false, null)?.fromEntry).toBeNull()
    expect(goalSpeed([at(10), at(20)], 2, false, { minute: 70, extra: 0 })?.fromEntry).toBe(0)
  })
})
