import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { decodeMatchSummary, type MatchSummaryDataset, type MatchSummaryGoalTuple, type MatchSummaryMissTuple } from '@/lib/public/matches/summary'
import { matchFlow } from '@/lib/public/matches/results'
import { goalKinds, goalsByBucket, minuteBucketOf, ownGoalsOf, penaltiesOf, recordValue, scorersOf, scorersText, scorersTitle } from '@/lib/public/matches/goals'

const match = (home: number, away: number, polandSide: 1 | 2 = 1) =>
  ({ idx: 0, id: 'm0', date: '2020-01-01', status: 'FINISHED', resultType: 'REGULAR_TIME', polandSide, homeGoals: home, awayGoals: away }) as PublicMatch

// Gol: [minuta, doliczona, strona, rodzaj (0 gol, 1 karny, 2 samobójczy), strzelec, asystent, kolejność].
const g = (minute: number, side: 1 | 2, scorer: number, kind = 0, extra = 0): MatchSummaryGoalTuple => [minute, extra, side, kind, scorer, -1, 0]

const flowOf = (home: number, away: number, goals: MatchSummaryGoalTuple[], misses: MatchSummaryMissTuple[] = [], polandSide: 1 | 2 = 1) => {
  const data: MatchSummaryDataset = {
    version: 1,
    people: [['p1', 'Robert', 'Lewandowski', null], ['p2', 'Piotr', 'Zieliński', null], ['r1', 'John', 'Smith', null], ['n1', 'Edson', 'Nascimento', 'Pelé']],
    countries: [],
    matches: [[0, null, null, goals, misses, [], [], [11, 11], null, []]],
  }
  return matchFlow(match(home, away, polandSide), decodeMatchSummary(data).get(0))!
}

describe('minuteBucketOf', () => {
  it('przedziały po 15 minut, doliczony czas w ostatnim przedziale połowy, dogrywka osobno', () => {
    const label = (minute: number | null) => minuteBucketOf({ minute })?.label ?? null
    expect([label(1), label(15), label(16), label(45), label(46), label(90), label(91), label(120), label(null)]).toEqual([
      '1–15', '1–15', '16–30', '31–45+', '46–60', '76–90+', 'Dogrywka', 'Dogrywka', null,
    ])
  })

  it('połowy: doliczony czas w swojej połowie, dogrywka osobno', () => {
    const label = (minute: number | null) => minuteBucketOf({ minute }, 'halves')?.label ?? null
    expect([label(1), label(45), label(46), label(90), label(91), label(null)]).toEqual(['1. połowa', '1. połowa', '2. połowa', '2. połowa', 'Dogrywka', null])
  })
})

describe('goalsByBucket', () => {
  it('zdobyte i stracone w przedziałach, osobno doliczony czas', () => {
    const flow = flowOf(2, 1, [g(10, 1, 0), g(45, 1, 1, 0, 2), g(90, 2, 2, 0, 3)])
    const counts = goalsByBucket(flow)
    expect(counts.get('1-15')).toEqual({ scored: 1, conceded: 0, stoppageScored: 0, stoppageConceded: 0 })
    expect(counts.get('31-45')).toEqual({ scored: 1, conceded: 0, stoppageScored: 1, stoppageConceded: 0 })
    expect(counts.get('76-90')).toEqual({ scored: 0, conceded: 1, stoppageScored: 0, stoppageConceded: 1 })
    expect(counts.has('46-60')).toBe(false)
    const halves = goalsByBucket(flow, 'halves')
    expect(halves.get('h1')).toEqual({ scored: 2, conceded: 0, stoppageScored: 1, stoppageConceded: 0 })
    expect(halves.get('h2')).toEqual({ scored: 0, conceded: 1, stoppageScored: 0, stoppageConceded: 1 })
  })
})

describe('scorersOf', () => {
  it('kolejność pierwszego gola, liczba goli, samobójcze rywala jako „sam.”, pseudonim zamiast nazwiska', () => {
    // Polska gościem (strona 2): samobójczy Smitha (strona 2, rodzaj 2) liczy się Polsce.
    const flow = flowOf(1, 4, [g(5, 2, 0, 1), g(20, 2, 1), g(30, 1, 3), g(60, 2, 2, 2), g(80, 2, 0, 0, 1)], [], 2)
    const poland = scorersOf(flow, true)
    expect(scorersText(poland)).toBe('Lewandowski 2, Zieliński, sam.')
    expect(scorersTitle(poland)).toBe("Robert Lewandowski 5' (k.), 80+1' · Piotr Zieliński 20' · samobójcze: 60' John Smith")
    expect(scorersText(scorersOf(flow, false))).toBe('Pelé')
  })
})

describe('penaltiesOf', () => {
  it('karne w meczu: wykorzystane (gole z karnego) i wszystkie (z obronionymi i chybionymi)', () => {
    const flow = flowOf(1, 1, [g(10, 1, 0, 1), g(50, 2, 2, 1)], [[30, 0, 1, 0, 1, -1, 0], [70, 0, 2, 1, 2, -1, 0], [88, 0, 2, 0, 2, -1, 0]])
    expect(penaltiesOf(flow)).toEqual({ poland: { scored: 1, taken: 2 }, rival: { scored: 1, taken: 3 } })
  })
})

describe('ownGoalsOf, goalKinds', () => {
  it('samobójcze — komu zaliczone; rodzaje goli obu drużyn', () => {
    // Polska gospodarzem: samobójczy Smitha (strona 1) — dla Polski, samobójczy Lewandowskiego (strona 2) — dla rywala.
    const flow = flowOf(3, 2, [g(5, 1, 0, 1), g(20, 1, 2, 2), g(30, 1, 1), g(60, 2, 0, 2), g(70, 2, 2)])
    expect(ownGoalsOf(flow)).toEqual({ forPoland: 1, forRival: 1 })
    expect(goalKinds([flow, flow])).toEqual({ poland: { play: 2, penalty: 2, own: 2 }, rival: { play: 2, penalty: 0, own: 2 } })
  })
})

describe('recordValue', () => {
  it('wynik: zwycięstwo, porażka, remis (bez 0:0), gole w meczu', () => {
    const win = { scored: 8, conceded: 1, flow: null }
    expect(recordValue('win', win)).toEqual({ value: 708, text: '8:1', detail: null })
    expect(recordValue('win', { scored: 7, conceded: 0, flow: null })!.value).toBeLessThan(708)
    expect(recordValue('loss', win)).toBeNull()
    expect(recordValue('loss', { scored: 0, conceded: 8, flow: null })).toEqual({ value: 808, text: '0:8', detail: null })
    expect(recordValue('draw', { scored: 0, conceded: 0, flow: null })).toBeNull()
    expect(recordValue('draw', { scored: 4, conceded: 4, flow: null })?.text).toBe('4:4')
    expect(recordValue('total', win)).toEqual({ value: 9, text: '9', detail: '8:1' })
  })

  it('przebieg: strzelcy, najwięcej goli jednego Polaka, karne, najszybszy i najpóźniejszy gol', () => {
    const flow = flowOf(4, 1, [g(3, 1, 0, 1), g(20, 1, 1), g(44, 2, 3), g(60, 1, 0), g(90, 1, 2, 2, 4)], [[30, 0, 1, 0, 0, -1, 0]])
    const item = { scored: 4, conceded: 1, flow }
    expect(recordValue('scorers', item)).toEqual({ value: 2, text: '2', detail: 'R. Lewandowski, P. Zieliński' })
    expect(recordValue('topScorer', item)).toEqual({ value: 2, text: '2', detail: 'R. Lewandowski' })
    expect(recordValue('penalties', item)).toEqual({ value: 201, text: '2', detail: 'wykorzystane 1 z 2' })
    expect(recordValue('fastestFor', item)).toEqual({ value: -300, text: "3'", detail: 'R. Lewandowski (k.)' })
    expect(recordValue('latestFor', item)).toEqual({ value: 9004, text: "90+4'", detail: 'J. Smith (sam.)' })
    expect(recordValue('fastestAgainst', item)?.detail).toBe('Pelé')
    expect(recordValue('halftime', { scored: 0, conceded: 0, flow: flowOf(0, 0, []) })).toBeNull()
  })

  it('połowy: najlepsza i najgorsza połowa meczu (2. połowa = wynik minus do przerwy, dogrywka się nie liczy)', () => {
    // 1. połowa 1:2, 2. połowa 3:0 (doliczony czas w swojej połowie).
    const flow = flowOf(4, 2, [g(10, 1, 0), g(20, 2, 2), g(40, 2, 2), g(50, 1, 0), g(70, 1, 1), g(90, 1, 1, 0, 3)])
    const item = { scored: 4, conceded: 2, flow }
    expect(recordValue('bestHalf', item)).toEqual({ value: 303, text: '3:0', score: [3, 0], detail: '2. połowa, mecz 4:2' })
    expect(recordValue('worstHalf', item)).toEqual({ value: 102, text: '1:2', score: [1, 2], detail: '1. połowa, mecz 4:2' })
    // Obie połowy po 2:0 — jedna wartość, obie w dopisku; bez przegranej połowy — brak najgorszej.
    const even = { scored: 4, conceded: 0, flow: flowOf(4, 0, [g(5, 1, 0), g(30, 1, 0), g(60, 1, 1), g(80, 1, 1)]) }
    expect(recordValue('bestHalf', even)).toEqual({ value: 202, text: '2:0', score: [2, 0], detail: '1. i 2. połowa, mecz 4:0' })
    expect(recordValue('worstHalf', even)).toBeNull()
    expect(recordValue('bestHalf', { scored: 0, conceded: 0, flow: flowOf(0, 0, []) })).toBeNull()
    // Dogrywka: 2. połowa z minut 46–90, gol w 105. minucie poza połowami.
    const extra = { scored: 2, conceded: 1, flow: { ...flowOf(2, 1, [g(30, 2, 2), g(75, 1, 0), g(105, 1, 1)]), length: 120 } }
    expect(recordValue('bestHalf', extra)).toEqual({ value: 101, text: '1:0', score: [1, 0], detail: '2. połowa, mecz 2:1' })
    expect(recordValue('worstHalf', extra)).toEqual({ value: 101, text: '0:1', score: [0, 1], detail: '1. połowa, mecz 2:1' })
  })
})
